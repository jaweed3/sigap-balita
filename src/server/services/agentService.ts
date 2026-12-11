import { db, nowIso, uuid } from "../infrastructure/db";
import { computeSKDN, scanMissingServices } from "../domain/scan";
import type {
  AgentOrchestrator,
  AgentRunInput,
  AgentRunResult,
} from "../ports/agent";
import type { ScanFlag } from "../../shared/types";
import {
  listChildren,
  listImmunizations,
  listMeasurements,
} from "../repositories/children";
import {
  insertAgentRun,
  insertCycle,
  insertReferral,
  insertTask,
  insertToolCall,
  setAgentRunCycle,
  setCycleAgentRun,
} from "../repositories/cycles";
import { listKaderAssignments } from "../repositories/users";
import { findPosyandu } from "../repositories/posyandus";
import { parseScanConfig } from "../domain/bidanSettings";
import { audit } from "../repositories/audit";
import { json } from "../infrastructure/db";

/**
 * Persistensi satu kali jalan agen: agent_run + scan_cycle + tool_calls +
 * tugas kunjungan & kandidat rujukan. Dipakai bersama oleh orkestrator
 * deterministik dan LLM (llmAgentService) — LLM tidak pernah menulis DB
 * sendiri; ia hanya memanggil tools hitung, hasilnyalah yang disimpan di
 * sini. Tugas selalu berstatus PENDING_MIDWIFE_APPROVAL: agen tidak
 * mengirim apa pun sebelum bidan menyetujui.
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
  },
): AgentRunResult {
  const run = db.transaction(() => {
    const now = nowIso();
    const children = listChildren(input.posyanduId);
    const assignments = listKaderAssignments(input.posyanduId);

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
        // Aturan bidan yang dipakai run ini — jejak bahwa bobot/ambang
        // terbaru memang yang menghasilkan antrean ini.
        scan_config: parseScanConfig(
          findPosyandu(input.posyanduId)?.scan_config,
        ),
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

    const taskFlags = flags.filter((f) =>
      f.codes.some((c) => c !== "SOURCE_MARKER_BGM"),
    );
    const steps: ToolStepRecord[] = [
      ...opts.steps,
      { name: "build_home_visit_queue", output: { tasks: taskFlags.length } },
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

    for (const f of flags) {
      const child = childById.get(f.child_id);
      if (!child) continue;
      const taskCodes = f.codes.filter((c) => c !== "SOURCE_MARKER_BGM");
      if (taskCodes.length > 0) {
        const kaderId = kaderForRt(child.rt_rw);
        if (kaderId) {
          insertTask({
            id: uuid(),
            posyandu_id: input.posyanduId,
            cycle_id: cycleId,
            child_id: f.child_id,
            assigned_kader_id: kaderId,
            reason_flags: f.codes.map((code, i) => ({
              code,
              detail: f.reasons[i] ?? code,
            })),
            priority_score: f.priority_score,
            status: "PENDING_MIDWIFE_APPROVAL",
            created_at: now,
            updated_at: now,
          });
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
      payload: { flags: flags.length, mode: opts.mode },
    });

    return { cycleId, agentRunId, mode: opts.mode, flags, summary };
  });
  return run();
}
/**
 * Orkestrator deterministik: menjalankan domain services yang sama yang
 * nantinya dipanggil LLM tool-calling. Mode fallback ini adalah jalur
 * produksi saat provider LLM tidak tersedia — bukan sekadar stub demo.
 */
export class DeterministicAgentOrchestrator implements AgentOrchestrator {
  async runScan(input: AgentRunInput): Promise<AgentRunResult> {
    const children = listChildren(input.posyanduId);
    const measurements = listMeasurements(input.posyanduId);
    const immunizations = listImmunizations(input.posyanduId);

    const summary = computeSKDN({
      children,
      measurements,
      period: input.period,
    });
    const scanConfig = parseScanConfig(
      findPosyandu(input.posyanduId)?.scan_config,
    );
    const flags = scanMissingServices({
      children,
      measurements,
      immunizations,
      period: input.period,
      weights: scanConfig.weights,
      absentMonthsTrigger: scanConfig.absentMonthsTrigger,
    });

    return persistScanRun(input, summary, flags, {
      mode: "DETERMINISTIC_FALLBACK",
      provider: null,
      model: null,
      status: "FALLBACK_COMPLETED",
      steps: [
        {
          name: "import_source_exports",
          output: {
            children: children.length,
            measurements: measurements.length,
            immunizations: immunizations.length,
          },
        },
        {
          name: "compute_skdn",
          input: { period: input.period },
          output: {
            period: input.period,
            S: summary.S,
            K: summary.K,
            D: summary.D,
            N: summary.N,
          },
        },
        {
          name: "scan_missing_services",
          input: { period: input.period },
          output: { flags: flags.length },
        },
      ],
    });
  }
}
