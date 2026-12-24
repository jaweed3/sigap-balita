import {
  evaluationCounts,
  getAgentRun,
  latestCycle,
  listCycles,
  listRealizationChecks,
  listReferralsForCycle,
  listTaskOutcomes,
  listTasksForCycle,
  listToolCalls,
} from "@server/modules/cycles/repository/cycles";
import {
  countChildren,
  listChildren,
  listImmunizations,
  listMeasurements,
} from "@server/modules/children/repository/children";
import { findPosyandu } from "@server/modules/shared/repository/posyandus";
import {
  countWaAttentionMessages,
  listMessages,
} from "@server/modules/messages/repository/messages";
import { immunizationCounts } from "@server/modules/children/domain/growth";
import { parseScanConfig } from "@server/modules/settings/domain/bidanSettings";
import {
  describeToolCall,
  flagBreakdown,
} from "@server/modules/agent/domain/agentTrace";
import {
  buildEfficiencySummary,
  registeredChildrenInPeriod,
} from "@server/modules/agent/domain/efficiencySummary";
import {
  kaderRtLoad,
  rtCoverageDrop,
  taskContextLine,
} from "@shared/agentContext";
import type {
  CapacityQueue,
  DataVerificationItem,
  EfficiencySummary,
  ScanTriageSummary,
} from "@shared/types";
import {
  findUserById,
  listKaderAssignments,
  listKaderAssignmentsWithLabel,
  type UserRow,
} from "@server/modules/users/repository/users";
import { countAudit } from "@server/modules/shared/repository/audit";
import {
  enrichReferral,
  parse,
  toAuditTrail,
} from "@server/modules/summary/service/summary/shared";

/**
 * Total imunisasi satu workspace (untuk badge menu Vaksinasi).
 *
 * Catatan Fase 2C (belum dikerjakan — benchmark dulu): fungsi ini memuat
 * SEMUA baris imunisasi posyandu untuk menghitung 4 angka. Benchmark
 * read-path (scripts/bench-api.ts) pada DB seed 48 balita menunjukkan
 * median <10ms, jadi belum concerning. Bila skala membesar, ganti dengan
 * satu query `COUNT(*) ... GROUP BY dose_status` + `COUNT(DISTINCT
 * child_id)` untuk yang MISSED — hasil identik, tanpa memuat baris.
 */
function immunizationTotals(posyanduId: string) {
  const all = listImmunizations(posyanduId);
  const byChild = new Map<string, number>();
  for (const im of all) {
    if (im.dose_status === "MISSED")
      byChild.set(im.child_id, (byChild.get(im.child_id) ?? 0) + 1);
  }
  return { ...immunizationCounts(all), children_with_missed: byChild.size };
}

/** Opsi kader untuk dropdown penugasan: satu baris per kader + wilayah RT-nya. */
function kaderOptions(posyanduId: string) {
  const byId = new Map<
    string,
    { id: string; label: string; rt_rw: string[] }
  >();
  for (const a of listKaderAssignmentsWithLabel(posyanduId)) {
    const row = byId.get(a.kader_user_id) ?? {
      id: a.kader_user_id,
      label: a.kader_label ?? "Kader",
      rt_rw: [],
    };
    row.rt_rw.push(a.rt_rw);
    byId.set(a.kader_user_id, row);
  }
  return [...byId.values()];
}

export interface ScanTriageView extends ScanTriageSummary {
  verification_items: DataVerificationItem[];
}

const EMPTY_TRIAGE: ScanTriageView = {
  needs_visit: 0,
  needs_verification: 0,
  verification_items: [],
};

const EMPTY_CAPACITY_QUEUE: CapacityQueue = {
  period: "",
  active_queue: [],
  waitlist: [],
  groups_per_rt: [],
  summary: {
    capacity_per_kader: 6,
    total_capacity: 0,
    eligible: 0,
    active_count: 0,
    waitlist_count: 0,
    kader_count: 0,
    rt_count: 0,
    assumption: null,
    notes: [],
  },
};

const EMPTY_EFFICIENCY_SUMMARY: EfficiencySummary = buildEfficiencySummary({
  period: "",
  capacityQueue: EMPTY_CAPACITY_QUEUE,
  children: [],
});

export function getSummary(user: UserRow) {
  const cycle = latestCycle(user.posyandu_id);
  if (!cycle)
    return {
      posyandu: null,
      cycle: null,
      summary: null,
      tasks: [],
      kaders: [],
      referrals: [],
      referral_counts: null,
      immunization_totals: null,
      flag_breakdown: [],
      scan_triage: EMPTY_TRIAGE,
      capacity_queue: EMPTY_CAPACITY_QUEUE,
      efficiency_summary: EMPTY_EFFICIENCY_SUMMARY,
      wa_attention_count: 0,
      agent_brief: null,
      children_total: countChildren(user.posyandu_id),
    };
  const posyandu = findPosyandu(user.posyandu_id);
  const referrals = listReferralsForCycle(cycle.id).map((r) =>
    enrichReferral(r, posyandu?.puskesmas_name ?? null),
  );
  const rawTasks = listTasksForCycle(cycle.id);
  const tasks = rawTasks.map((t) => {
    const flags = parse(t.reason_flags) ?? [];
    return {
      ...t,
      reason_flags: flags,
      context_line: taskContextLine(flags, t.priority_score ?? 0),
    };
  });

  // Ringkasan eksekutif agen untuk panel "Ringkasan siklus ini" di halaman
  // Jejak Agen: before–after siklus, penurunan cakupan per RT, beban kader.
  // Urgensi tugas TIDAK dihitung di sini — antrean Perlu Kunjungan sudah
  // terurut priority_score DESC dari repository.
  const summaryNow = parse(cycle.summary);
  const prevCycle = listCycles(user.posyandu_id, 2)[1] ?? null;
  const prevTasks = prevCycle ? listTasksForCycle(prevCycle.id) : [];
  const assignments = listKaderAssignments(user.posyandu_id);
  const children = listChildren(user.posyandu_id);
  const pendingTasks = tasks.filter(
    (t) => t.status === "PENDING_MIDWIFE_APPROVAL",
  );
  const agent_brief = {
    period: cycle.period_label,
    tasks_total: tasks.length,
    pending: pendingTasks.length,
    previous: prevCycle
      ? {
          period: prevCycle.period_label,
          tasks_total: prevTasks.length,
          pending: prevTasks.filter(
            (t: any) => t.status === "PENDING_MIDWIFE_APPROVAL",
          ).length,
          summary: parse(prevCycle.summary),
        }
      : null,
    // Catatan Fase 2C (belum dikerjakan — benchmark dulu): rtCoverageDrop
    // memuat semua balita + penimbangan posyandu. Pada skala seed (48
    // balita) median /summary <10ms; bila membesar, hitung penurunan
    // cakupan per RT dengan agregasi SQL per (rt_rw, period_label).
    rt_drop: rtCoverageDrop(
      children,
      listMeasurements(user.posyandu_id),
      cycle.period_label,
    ),
    rt_load: kaderRtLoad(
      rawTasks,
      assignments,
      (id) => findUserById(id)?.display_name ?? null,
    ),
    summary: summaryNow,
  };
  // Daftar verifikasi data diambil dari output scan tersimpan (jalur data
  // yang sudah ada). Tidak ada kolom DB baru; UI tinggal memakai kontrak
  // ScanTriageView dari shared/types.ts saat halaman verifikasi dibuat.
  const runOutput = cycle.agent_run_id
    ? parse(getAgentRun(cycle.agent_run_id)?.output_summary)
    : null;
  const capacityQueue: CapacityQueue =
    runOutput?.capacity_queue !== undefined
      ? (runOutput.capacity_queue as CapacityQueue)
      : EMPTY_CAPACITY_QUEUE;
  const savedTriage = runOutput?.triage;
  const scan_triage: ScanTriageView = savedTriage
    ? {
        needs_visit: savedTriage.needs_visit ?? runOutput.flags ?? tasks.length,
        needs_verification: savedTriage.needs_verification ?? 0,
        verification_items: Array.isArray(savedTriage.verification_items)
          ? savedTriage.verification_items
          : [],
      }
    : {
        ...EMPTY_TRIAGE,
        needs_visit: runOutput?.flags ?? tasks.length,
      };

  return {
    // Tujuan rujukan yang jelas di UI: selalu ke Puskesmas binaan posyandu ini.
    posyandu: posyandu
      ? {
          id: posyandu.id,
          name: posyandu.name,
          village: posyandu.village,
          puskesmas_name: posyandu.puskesmas_name,
          scan_config: parseScanConfig(posyandu.scan_config),
        }
      : null,
    cycle: { ...cycle, summary: parse(cycle.summary) },
    summary: parse(cycle.summary),
    tasks,
    kaders: kaderOptions(user.posyandu_id),
    referrals,
    referral_counts: {
      all: referrals.length,
      pending: referrals.filter((r) => r.status === "PENDING_MIDWIFE_APPROVAL")
        .length,
      approved: referrals.filter((r) => r.status === "APPROVED").length,
      sent: referrals.filter((r) => r.status === "SENT").length,
      resolved: referrals.filter((r) => r.status === "RESOLVED").length,
      rejected: referrals.filter((r) => r.status === "REJECTED").length,
    },
    immunization_totals: immunizationTotals(user.posyandu_id),
    // Ringkasan "kenapa anak masuk daftar" untuk halaman Jejak Agen.
    flag_breakdown: flagBreakdown(tasks),
    // Dua jalur triage siap tampil UI, tanpa kode teknis mentah pada alasan.
    scan_triage,
    // Antrean sadar kapasitas siap tampil UI: active_queue (PENDING_MIDWIFE_APPROVAL)
    // dan waitlist (WAITLISTED_NO_TASK, tanpa tugas aktif).
    capacity_queue: capacityQueue,
    // Ringkasan efisiensi transparan (UNIDA-534) siap UI: asumsi, label
    // simulasi, dan angka server mengikuti capacity_queue di atas. Run lama
    // sebelum 534 belum menyimpan efficiency_summary, jadi hasilnya diturunkan
    // dari capacity_queue dan register yang sama bila konsisten.
    efficiency_summary:
      runOutput?.efficiency_summary !== undefined
        ? (runOutput.efficiency_summary as EfficiencySummary)
        : runOutput?.capacity_queue !== undefined &&
            capacityQueue.active_queue.length <=
              registeredChildrenInPeriod(children, cycle.period_label)
          ? buildEfficiencySummary({
              period: cycle.period_label,
              capacityQueue,
              children,
            })
          : EMPTY_EFFICIENCY_SUMMARY,
    // Badge sidebar Evaluasi & WA: cukup angkanya — daftar pesan, jejak
    // audit, dan langkah agen dimuat halaman masing-masing lewat
    // /messages, /audit-trail, /agent-trace (dulu semua menumpang di
    // /summary sehingga setiap mutasi memuat ulang ketiganya).
    wa_attention_count: countWaAttentionMessages(user.posyandu_id),
    agent_brief,
    // Total balita live untuk badge menu Data Ibu & Balita — summary.S di
    // atas adalah snapshot SKDN siklus dan tidak berubah saat anak baru
    // ditambahkan di tengah siklus.
    children_total: countChildren(user.posyandu_id),
  };
}

/** Jejak agen siklus terakhir (run + langkah tool) untuk halaman Jejak Agen. */
export function getAgentTrace(user: UserRow) {
  const cycle = latestCycle(user.posyandu_id);
  if (!cycle?.agent_run_id) return { agentRun: null, toolCalls: [] };
  const agentRun = getAgentRun(cycle.agent_run_id);
  if (!agentRun) return { agentRun: null, toolCalls: [] };
  const tasks = listTasksForCycle(cycle.id);
  const referralPending = listReferralsForCycle(cycle.id).filter(
    (r) => r.status === "PENDING_MIDWIFE_APPROVAL",
  ).length;
  return {
    agentRun: {
      ...agentRun,
      input_summary: parse(agentRun.input_summary),
      output_summary: parse(agentRun.output_summary),
    },
    // Tiap langkah tool call diterjemahkan server menjadi judul/fakta bahasa polos.
    toolCalls: listToolCalls(agentRun.id).map((tc) => {
      const out = parse(tc.output_summary) ?? {};
      return {
        ...tc,
        output_summary: out,
        step: describeToolCall(tc.tool_name, out, {
          taskCount: tasks.length,
          referralPending,
        }),
      };
    }),
  };
}

/** Jejak audit terakhir untuk panel Pengaturan (sebelumnya menumpang /summary). */
export function getAuditTrail(user: UserRow) {
  return {
    audit_trail: toAuditTrail(user.posyandu_id),
    audit_trail_total: countAudit(user.posyandu_id),
  };
}

/** Log WA dashboard bidan (sebelumnya menumpang /summary; SQL sudah LIMIT 200). */
export function getWaMessages(user: UserRow) {
  return { messages: listMessages(user.posyandu_id) };
}

export function getEvaluation(user: UserRow) {
  const cycle = latestCycle(user.posyandu_id);
  if (!cycle)
    return {
      counts: [],
      outcomes: [],
      absence_reasons: [],
      aged_tasks: [],
      task_outcomes: [],
      realization: { previous_period: null, current_period: null, checks: [] },
    };
  return {
    ...evaluationCounts(cycle.id),
    task_outcomes: listTaskOutcomes(cycle.id),
    realization: listRealizationChecks(user.posyandu_id),
  };
}
