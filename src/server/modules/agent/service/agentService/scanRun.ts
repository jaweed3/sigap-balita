import { db, json, nowIso, uuid } from "@server/infrastructure/db";
import { computeSKDN } from "@server/modules/agent/domain/scan";
import { buildCapacityQueue } from "@server/modules/agent/domain/capacityQueue";
import { buildEfficiencySummary } from "@server/modules/agent/domain/efficiencySummary";
import {
  composeCanonicalDraft,
  type ReminderDraft,
} from "@server/modules/agent/domain/agentTools/reminderDraft";
import type { AgentRunInput, AgentRunResult } from "@server/ports/agent";
import type { DataVerificationItem, ScanFlag } from "@shared/types";
import {
  listChildren,
  listImmunizations,
  listMeasurements,
} from "@server/modules/children/repository/children";
import {
  ACTIVE_TASK_STATUSES,
  insertAgentRun,
  insertCycle,
  insertReferral,
  insertTask,
  insertToolCall,
  latestCycle,
  listActiveTasksFromOlderCycles,
  listTasksForCycle,
  setAgentRunCycle,
  setCycleAgentRun,
} from "@server/modules/cycles/repository/cycles";
import { listKaderAssignmentsWithLabel } from "@server/modules/users/repository/users";
import { findPosyandu } from "@server/modules/shared/repository/posyandus";
import { parseScanConfig } from "@server/modules/settings/domain/bidanSettings";
import { audit } from "@server/modules/shared/repository/audit";

/**
 * Persistensi satu kali jalan agen: agent_run + scan_cycle + tool_calls +
 * tugas kunjungan & kandidat rujukan. Dipakai bersama oleh orkestrator
 * deterministik dan LLM (llmAgentService) — LLM tidak pernah menulis DB
 * sendiri; ia hanya memanggil tools hitung, hasilnyalah yang disimpan di
 * sini. Tugas baru berstatus PENDING_MIDWIFE_APPROVAL: agen tidak
 * mengirim apa pun sebelum bidan menyetujui — kecuali keputusan bidan
 * dari siklus sebelumnya yang masih relevan (APPROVED/tundaan dibawa ke
 * siklus baru; tugas yang sudah berjalan di kader tidak diduplikasi),
 * lihat carry-over di bawah (UJI-01).
 */
export type ScanSummary = ReturnType<typeof computeSKDN>;

/** Satu langkah tool agen: nama tool, input teredaksi, ringkasan output. */
export interface ToolStepRecord {
  name: string;
  input?: Record<string, unknown>;
  output: Record<string, unknown>;
}

/** Input tool yang aman disimpan di audit: hanya skalar pendek, tanpa PII bebas. */
function redactInput(
  input: Record<string, unknown> | undefined,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input ?? {})) {
    if (typeof v === "string") out[k] = v.slice(0, 80);
    else if (typeof v === "number" || typeof v === "boolean") out[k] = v;
  }
  return out;
}

export function persistScanRun(
  input: AgentRunInput,
  summary: ScanSummary,
  flags: ScanFlag[],
  opts: {
    mode: "LLM" | "DETERMINISTIC_FALLBACK";
    provider: string | null;
    model: string | null;
    status: string;
    steps: ToolStepRecord[];
    narrative?: string | null;
    reminderDrafts?: Record<string, ReminderDraft>;
    verification: DataVerificationItem[];
  },
): AgentRunResult {
  const run = db.transaction(() => {
    const now = nowIso();
    const children = listChildren(input.posyanduId);
    const measurements = listMeasurements(input.posyanduId);
    const immunizations = listImmunizations(input.posyanduId);
    const dataset = { children, measurements, immunizations };
    const assignments = listKaderAssignmentsWithLabel(input.posyanduId);
    const scanConfig = parseScanConfig(
      findPosyandu(input.posyanduId)?.scan_config,
    );
    // Draf dari tool LLM hanya dipakai bila alias, periode, dan statusnya
    // kanonis; sisanya disusun deterministik dari flag yang sama.
    const llmDraftByChildId = new Map<string, ReminderDraft>();
    for (const draft of Object.values(opts.reminderDrafts ?? {})) {
      const child = children.find((c) => c.child_alias === draft.child_alias);
      if (
        child &&
        draft.period === input.period &&
        draft.status === "PENDING_MIDWIFE_APPROVAL"
      ) {
        llmDraftByChildId.set(child.id, draft);
      }
    }

    // Satu sumber daftar status aktif dengan tampilan bidan/kader.
    const DOWNSTREAM_ACTIVE = new Set<string>(ACTIVE_TASK_STATUSES);
    // Carry-over keputusan bidan dari siklus terakhir (UJI-01): pindai ulang
    // tidak boleh menghapus persetujuan/tundaan yang sudah dibuat manual,
    // dan tidak boleh menduplikasi tugas yang sudah berjalan di kader.
    const previousCycle = latestCycle(input.posyanduId);
    const previousTaskByChild = new Map<string, any>();
    if (previousCycle) {
      for (const t of listTasksForCycle(previousCycle.id)) {
        if (!previousTaskByChild.has(t.child_id)) {
          previousTaskByChild.set(t.child_id, t);
        }
      }
    }
    // Tugas aktif bisa tinggal di siklus yang lebih lama daripada siklus
    // terakhir (siklus di antaranya tidak punya tugas untuk anak itu karena
    // dilewati carry-over). Tanpa ini, pindai ulang berikutnya akan membuat
    // tugas baru untuk anak yang sama = duplikasi.
    for (const t of listActiveTasksFromOlderCycles(
      input.posyanduId,
      previousCycle?.id ?? null,
    )) {
      const existing = previousTaskByChild.get(t.child_id);
      if (!existing || !DOWNSTREAM_ACTIVE.has(existing.status)) {
        previousTaskByChild.set(t.child_id, t);
      }
    }
    const carried = {
      approved: 0,
      postponed: 0,
      skippedActive: 0,
      fromCycleId: previousCycle?.id ?? null,
    };

    const taskFlags = flags.filter((f) =>
      f.codes.some((c) => c !== "SOURCE_MARKER_BGM"),
    );
    // Kapasitas dihitung server dari flag kanonis jalur kunjungan yang sama
    // untuk fallback dan LLM. Kontrak antrean sadar kapasitas disimpan di
    // output_summary.capacity_queue (active_queue + waitlist + groups_per_rt)
    // untuk dipakai UI/approval. Persistensi visit_tasks tetap membuat tugas
    // PENDING_MIDWIFE_APPROVAL untuk seluruh flag kanonis agar kontrak
    // 529/530/533 tidak berubah; tidak ada dispatch, dan bidan memakai
    // active_queue untuk membatasi persetujuan sesuai kapasitas.
    const capacityQueue = buildCapacityQueue({
      period: input.period,
      flags: taskFlags,
      children,
      kaderAssignments: assignments,
      capacityPerKader: scanConfig.weeklyVisitCapacityPerKader,
    });
    // Ringkasan efisiensi (UNIDA-534) dihitung server dari capacity_queue dan
    // register yang sama untuk fallback maupun LLM, dengan asumsi simulasi
    // yang ikut tertulis di kontrak output run.
    const efficiencySummary = buildEfficiencySummary({
      period: input.period,
      capacityQueue,
      children,
    });

    const cycleId = uuid();
    const agentRunId = uuid();

    // agent_run dibuat lebih dulu (scan_cycle_id masih null) agar FK tidak melingkar;
    // setelah cycle ada, kedua ujungnya ditautkan.
    insertAgentRun({
      id: agentRunId,
      posyandu_id: input.posyanduId,
      import_run_id: input.importRunId,
      scan_cycle_id: null,
      triggered_by_type: "USER",
      triggered_by_user_id: input.triggeredByUserId,
      status: opts.status,
      mode: opts.mode,
      provider: opts.provider,
      model: opts.model,
      input_summary: { period: input.period, children: children.length },
      output_summary: {
        flags: flags.length,
        summary,
        // Dua jalur triage (UNIDA-533) disimpan di output scan yang sudah ada
        // agar bidan bisa melihat daftar verifikasi lewat /summary tanpa
        // kolom tambahan. Penilaian kualitas data, bukan diagnosis.
        triage: {
          needs_visit: flags.length,
          needs_verification: opts.verification.length,
          verification_items: opts.verification,
        },
        // Antrean sadar kapasitas (UNIDA-532): kontrak data bersama UI.
        // Waitlist berstatus WAITLISTED_NO_TASK dan belum menjadi tugas aktif
        // sebelum kapasitas dibuka atau bidan menyetujui.
        capacity_queue: capacityQueue,
        efficiency_summary: efficiencySummary,
        // Aturan bidan yang dipakai run ini — jejak bahwa bobot/ambang
        // terbaru memang yang menghasilkan antrean ini.
        scan_config: scanConfig,
        ...(opts.narrative
          ? { agent_narrative: opts.narrative.slice(0, 2000) }
          : {}),
      },
      error_message: null,
      started_at: now,
      finished_at: now,
      created_at: now,
    });
    insertCycle({
      id: cycleId,
      posyandu_id: input.posyanduId,
      import_run_id: input.importRunId,
      agent_run_id: agentRunId,
      period_label: input.period,
      status: "PENDING_MIDWIFE_APPROVAL",
      summary: json(summary),
      created_at: now,
    });
    setAgentRunCycle(agentRunId, cycleId);
    setCycleAgentRun(cycleId, agentRunId);

    const steps: ToolStepRecord[] = [
      ...opts.steps,
      ...(opts.mode === "DETERMINISTIC_FALLBACK"
        ? [
            {
              name: "draft_reminder_message",
              output: {
                drafts: taskFlags.length,
                status: "PENDING_MIDWIFE_APPROVAL",
              },
            },
          ]
        : []),
      {
        name: "build_home_visit_queue",
        output: {
          tasks: taskFlags.length,
          needs_verification: opts.verification.length,
          capacity_per_kader: capacityQueue.summary.capacity_per_kader,
          total_capacity: capacityQueue.summary.total_capacity,
          active_count: capacityQueue.summary.active_count,
          waitlist_count: capacityQueue.summary.waitlist_count,
          assumption: capacityQueue.summary.assumption,
          targeted_visits: efficiencySummary.targeted_visits,
          blanket_visits: efficiencySummary.blanket_visits,
          visits_saved: efficiencySummary.visits_saved,
          savings_percent: efficiencySummary.savings_percent,
          minutes_per_visit: efficiencySummary.minutes_per_visit,
        },
      },
      {
        name: "request_midwife_approval",
        output: { status: "PENDING_MIDWIFE_APPROVAL" },
      },
    ];
    steps.forEach((s, i) => {
      insertToolCall({
        id: uuid(),
        agent_run_id: agentRunId,
        step_no: i + 1,
        tool_name: s.name,
        status: "COMPLETED",
        input_redacted: redactInput(s.input),
        output_summary: s.output,
        duration_ms: 10 + i * 5,
        created_at: now,
      });
    });

    const kaderForRt = (rt: string) =>
      assignments.find((a) => a.rt_rw === rt)?.kader_user_id ??
      assignments[0]?.kader_user_id;
    const childById = new Map(children.map((c) => [c.id, c]));
    let draftsCreated = 0;

    for (const f of flags) {
      const child = childById.get(f.child_id);
      if (!child) continue;
      const taskCodes = f.codes.filter((c) => c !== "SOURCE_MARKER_BGM");
      if (taskCodes.length > 0) {
        const previous = previousTaskByChild.get(f.child_id) as any | undefined;
        const reasonFlags = f.codes.map((code, i) => ({
          code,
          detail: f.reasons[i] ?? code,
        }));
        if (previous && DOWNSTREAM_ACTIVE.has(previous.status as string)) {
          // Sudah di tangan kader dari siklus lama — jangan buat tugas
          // ganda di siklus baru; tugas lama tetap tampil sebagai tugas
          // berjalan (scope latest kader mencakupnya).
          carried.skippedActive++;
        } else if (previous && previous.status === "APPROVED") {
          // Persetujuan bidan dibawa: tetap APPROVED ke kader yang sama.
          insertTask({
            id: uuid(),
            posyandu_id: input.posyanduId,
            cycle_id: cycleId,
            child_id: f.child_id,
            assigned_kader_id: previous.assigned_kader_id,
            reason_flags: reasonFlags,
            priority_score: f.priority_score,
            status: "APPROVED",
            approved_by: previous.approved_by ?? null,
            approved_at: previous.approved_at ?? null,
            created_at: now,
            updated_at: now,
          });
          carried.approved++;
        } else if (previous && previous.status === "DRAFT") {
          // Tundaan bidan dibawa beserta alasannya.
          insertTask({
            id: uuid(),
            posyandu_id: input.posyanduId,
            cycle_id: cycleId,
            child_id: f.child_id,
            assigned_kader_id: previous.assigned_kader_id,
            reason_flags: reasonFlags,
            priority_score: f.priority_score,
            status: "DRAFT",
            postponement_reason: previous.postponement_reason ?? null,
            created_at: now,
            updated_at: now,
          });
          carried.postponed++;
        } else {
          const kaderId = kaderForRt(child.rt_rw);
          if (kaderId) {
            const llmDraft = llmDraftByChildId.get(f.child_id);
            const draft =
              llmDraft ?? composeCanonicalDraft(dataset, f, input.period);
            insertTask({
              id: uuid(),
              posyandu_id: input.posyanduId,
              cycle_id: cycleId,
              child_id: f.child_id,
              assigned_kader_id: kaderId,
              reason_flags: reasonFlags,
              priority_score: f.priority_score,
              status: "PENDING_MIDWIFE_APPROVAL",
              reminder_draft: draft.draft_body,
              reminder_follow_up_reason: draft.follow_up_reason,
              reminder_draft_status: "PENDING_MIDWIFE_APPROVAL",
              reminder_draft_source: llmDraft
                ? "LLM_TOOL"
                : "DETERMINISTIC_FALLBACK",
              created_at: now,
              updated_at: now,
            });
            draftsCreated++;
          }
        }
      }
      if (f.needs_midwife_review) {
        insertReferral({
          id: uuid(),
          posyandu_id: input.posyanduId,
          cycle_id: cycleId,
          child_id: f.child_id,
          source_task_id: null,
          reason:
            f.reasons
              .filter((_, i) => f.codes[i] === "SOURCE_MARKER_BGM")
              .join("; ") || "Penanda sumber memerlukan review bidan",
          status: "PENDING_MIDWIFE_APPROVAL",
          created_at: now,
          updated_at: now,
        });
      }
    }

    audit({
      posyandu_id: input.posyanduId,
      actor_type: "AI_AGENT",
      entity_type: "scan_cycle",
      entity_id: cycleId,
      action: "SCAN_COMPLETED",
      tool_name: "scan_missing_services",
      payload: {
        flags: flags.length,
        needs_visit: flags.length,
        needs_verification: opts.verification.length,
        reminder_drafts: draftsCreated,
        mode: opts.mode,
        carried_from_cycle_id: carried.fromCycleId,
        carried_approved: carried.approved,
        carried_postponed: carried.postponed,
        skipped_active: carried.skippedActive,
        capacity_per_kader: capacityQueue.summary.capacity_per_kader,
        active_count: capacityQueue.summary.active_count,
        waitlist_count: capacityQueue.summary.waitlist_count,
      },
    });

    return {
      cycleId,
      agentRunId,
      mode: opts.mode,
      flags,
      verification: opts.verification,
      summary,
      carried,
    };
  });
  return run();
}
