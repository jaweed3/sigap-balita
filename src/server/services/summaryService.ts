import { evaluationCounts, getAgentRun, latestCycle, listReferralsForCycle, listTasksForCycle, listToolCalls } from "../repositories/cycles";
import { listChildren, listImmunizations, listMeasurements } from "../repositories/children";
import { findPosyandu } from "../repositories/posyandus";
import { listMessages } from "../repositories/messages";
import { assessMeasurements, attentionReasons, immunizationCounts } from "../domain/growth";
import { nextReferralAction, referralSourceLabel, referralStepIndex } from "../domain/referral";
import { paginate } from "../domain/pagination";
import { describeToolCall, flagBreakdown } from "../domain/agentTrace";
import { listRecentAudit } from "../repositories/audit";
import type { UserRow } from "../repositories/users";

function parse(v: unknown): any {
  if (typeof v !== "string") return v;
  try { return JSON.parse(v); } catch { return v; }
}

/**
 * DTO rujukan untuk UI: status mentah + turunan domain (langkah stepper,
 * aksi berikutnya yang sah, sumber, tujuan Puskesmas).
 * UI tinggal me-render — tidak menghitung alur sendiri.
 */
function enrichReferral(r: any, puskesmasName: string | null) {
  return {
    ...r,
    step_index: referralStepIndex(r.status),
    next_action: nextReferralAction(r.status),
    source_label: referralSourceLabel(r),
    destination_puskesmas: puskesmasName ?? "Puskesmas",
  };
}

const AUDIT_ACTOR_LABEL: Record<string, string> = {
  AI_AGENT: "Agen",
  MIDWIFE: "Bidan",
  KADER: "Kader",
  SYSTEM: "Sistem",
};

const AUDIT_ACTION_LABEL: Record<string, string> = {
  IMPORT_CONFIRMED: "Impor data dikonfirmasi",
  SCAN_COMPLETED: "Pindaian layanan terlewat selesai",
  TASK_APPROVED: "Tugas kunjungan disetujui",
  TASK_POSTPONED: "Tugas kunjungan ditunda",
  CYCLE_DISPATCHED: "Tugas dikirim ke kader",
  OUTCOME_RECORDED: "Hasil kunjungan kader dicatat",
  REFERRAL_CREATED: "Kandidat rujukan dibuat",
  REFERRAL_APPROVED: "Rujukan disetujui bidan",
  REFERRAL_REJECTED: "Rujukan ditolak bidan",
  REFERRAL_SENT_TO_PUSKESMAS: "Rujukan dikirim ke Puskesmas",
  REFERRAL_RESOLVED: "Rujukan ditandai selesai ditangani",
  IMMUNIZATION_STATUS_UPDATED: "Status vaksin diubah bidan",
  CYCLE_CLOSED: "Siklus ditutup",
};

/** Total imunisasi satu workspace (untuk badge menu Vaksinasi). */
function immunizationTotals(posyanduId: string) {
  const all = listImmunizations(posyanduId);
  const byChild = new Map<string, number>();
  for (const im of all) {
    if (im.dose_status === "MISSED") byChild.set(im.child_id, (byChild.get(im.child_id) ?? 0) + 1);
  }
  return { ...immunizationCounts(all), children_with_missed: byChild.size };
}

export function getSummary(user: UserRow) {
  const cycle = latestCycle(user.posyandu_id);
  if (!cycle) return { posyandu: null, cycle: null, summary: null, tasks: [], referrals: [], referral_counts: null, immunization_totals: null, flag_breakdown: [], audit_trail: [], agentRun: null, toolCalls: [] };
  const agentRun = cycle.agent_run_id ? getAgentRun(cycle.agent_run_id) : null;
  const posyandu = findPosyandu(user.posyandu_id);
  const referrals = listReferralsForCycle(cycle.id).map((r) => enrichReferral(r, posyandu?.puskesmas_name ?? null));
  const tasks = listTasksForCycle(cycle.id).map((t) => ({ ...t, reason_flags: parse(t.reason_flags) }));
  return {
    // Tujuan rujukan yang jelas di UI: selalu ke Puskesmas binaan posyandu ini.
    posyandu: posyandu ? { id: posyandu.id, name: posyandu.name, village: posyandu.village, puskesmas_name: posyandu.puskesmas_name } : null,
    cycle: { ...cycle, summary: parse(cycle.summary) },
    summary: parse(cycle.summary),
    tasks,
    referrals,
    referral_counts: {
      all: referrals.length,
      pending: referrals.filter((r) => r.status === "PENDING_MIDWIFE_APPROVAL").length,
      approved: referrals.filter((r) => r.status === "APPROVED").length,
      sent: referrals.filter((r) => r.status === "SENT").length,
      resolved: referrals.filter((r) => r.status === "RESOLVED").length,
      rejected: referrals.filter((r) => r.status === "REJECTED").length,
    },
    immunization_totals: immunizationTotals(user.posyandu_id),
    // Ringkasan "kenapa anak masuk daftar" + jejak audit untuk halaman Jejak Agen.
    flag_breakdown: flagBreakdown(tasks),
    audit_trail: listRecentAudit(user.posyandu_id, 10).map((a) => ({
      actor_label: AUDIT_ACTOR_LABEL[a.actor_type] ?? a.actor_type,
      action_label: AUDIT_ACTION_LABEL[a.action] ?? a.action.replace(/_/g, " "),
      decision_reason: a.decision_reason,
      created_at: a.created_at,
    })),
    agentRun: agentRun ? { ...agentRun, input_summary: parse(agentRun.input_summary), output_summary: parse(agentRun.output_summary) } : null,
    // Tiap langkah tool call diterjemahkan server menjadi judul/fakta bahasa polos.
    toolCalls: agentRun ? listToolCalls(agentRun.id).map((tc) => {
      const out = parse(tc.output_summary) ?? {};
      return {
        ...tc,
        output_summary: out,
        step: describeToolCall(tc.tool_name, out, {
          taskCount: tasks.length,
          referralPending: referrals.filter((r) => r.status === "PENDING_MIDWIFE_APPROVAL").length,
        }),
      };
    }) : [],
    messages: listMessages(user.posyandu_id),
  };
}

export function getEvaluation(user: UserRow) {
  const cycle = latestCycle(user.posyandu_id);
  if (!cycle) return { counts: [], outcomes: [] };
  return evaluationCounts(cycle.id);
}

export interface ChildrenQuery {
  page?: number;
  perPage?: number;
  q?: string;
  rt?: string;
  status?: "all" | "attention" | "ok";
}

/**
 * Daftar ibu & balita untuk monitor bidan — difilter, dinilai, dan
 * dipaginasi di server. Client hanya mengirim query (cari/RT/status/halaman)
 * dan me-render DTO yang sudah memuat penilaian per penimbangan,
 * alasan perhatian, dan hitungan imunisasi.
 */
export function getChildrenMonitoring(user: UserRow, query: ChildrenQuery = {}) {
  const children = listChildren(user.posyandu_id);
  const measurements = listMeasurements(user.posyandu_id);
  const immunizations = listImmunizations(user.posyandu_id);
  const cycle = latestCycle(user.posyandu_id);
  const tasks = cycle ? listTasksForCycle(cycle.id).map((t) => ({ ...t, reason_flags: parse(t.reason_flags) })) : [];
  const posyandu = findPosyandu(user.posyandu_id);
  const referrals = cycle ? listReferralsForCycle(cycle.id) : [];

  const measByChild = new Map<string, typeof measurements>();
  for (const m of measurements) {
    const arr = measByChild.get(m.child_id) ?? [];
    arr.push(m);
    measByChild.set(m.child_id, arr);
  }
  const immByChild = new Map<string, typeof immunizations>();
  for (const im of immunizations) {
    const arr = immByChild.get(im.child_id) ?? [];
    arr.push(im);
    immByChild.set(im.child_id, arr);
  }
  const taskByChild = new Map<string, any>();
  for (const t of tasks) taskByChild.set(t.child_id, t);
  const refByChild = new Map<string, any>();
  for (const r of referrals) refByChild.set(r.child_id, r);

  const all = children.map((c) => {
    const mList = measByChild.get(c.id) ?? [];
    const iList = immByChild.get(c.id) ?? [];
    const assessed = assessMeasurements(mList);
    const latest = assessed.length > 0 ? assessed[assessed.length - 1] : null;
    const prev = assessed.length > 1 ? assessed[assessed.length - 2] : null;
    const reasons = attentionReasons({
      measurements: mList,
      immunizations: iList,
      hasActiveTask: taskByChild.has(c.id),
      hasActiveReferral: refByChild.has(c.id),
    });
    const activeRef = refByChild.get(c.id);
    return {
      ...c,
      latest_measurement: latest,
      prev_measurement: prev,
      measurements: assessed,
      immunizations: iList,
      immunization_counts: immunizationCounts(iList),
      active_task: taskByChild.get(c.id) ?? null,
      active_referral: activeRef ? enrichReferral(activeRef, posyandu?.puskesmas_name ?? null) : null,
      needs_attention: reasons.length > 0,
      attention_reasons: reasons,
    };
  });

  const q = (query.q ?? "").trim().toLowerCase();
  const rt = query.rt ?? "ALL";
  const status = query.status ?? "all";
  const filtered = all.filter((c) => {
    if (rt !== "ALL" && c.rt_rw !== rt) return false;
    if (status === "attention" && !c.needs_attention) return false;
    if (status === "ok" && c.needs_attention) return false;
    if (!q) return true;
    return `${c.child_name ?? ""} ${c.mother_name ?? ""} ${c.child_alias ?? ""} ${c.rt_rw ?? ""}`.toLowerCase().includes(q);
  });

  const page = paginate(filtered, query.page ?? 1, Math.min(50, Math.max(1, query.perPage ?? 10)));
  return {
    children: page.items,
    pagination: {
      page: page.page, perPage: page.perPage, totalPages: page.totalPages,
      total: page.total, from: page.from, to: page.to,
    },
    totals: {
      all: all.length,
      attention: all.filter((c) => c.needs_attention).length,
      ok: all.filter((c) => !c.needs_attention).length,
    },
    rt_list: [...new Set(all.map((c) => c.rt_rw).filter(Boolean))].sort(),
  };
}

export interface VaccinationQuery {
  page?: number;
  perPage?: number;
  q?: string;
  filter?: "all" | "missed" | "incomplete";
}

/**
 * Papan Vaksinasi: satu halaman khusus mengelola status vaksin per balita.
 * Server yang memfilter/memaginasi dan menghitung ringkasan per anak;
 * client me-render chip per antigen dari `dose_status` + `immunization_counts`
 * dan mengirim perubahan lewat POST /children/:id/immunizations/:id/status.
 */
export function getVaccinationBoard(user: UserRow, query: VaccinationQuery = {}) {
  const children = listChildren(user.posyandu_id);
  const immunizations = listImmunizations(user.posyandu_id);

  const immByChild = new Map<string, typeof immunizations>();
  for (const im of immunizations) {
    const arr = immByChild.get(im.child_id) ?? [];
    arr.push(im);
    immByChild.set(im.child_id, arr);
  }

  const all = children.map((c) => {
    const iList = immByChild.get(c.id) ?? [];
    return {
      id: c.id,
      child_alias: c.child_alias,
      child_name: c.child_name,
      date_of_birth: c.date_of_birth,
      sex: c.sex,
      mother_name: c.mother_name,
      rt_rw: c.rt_rw,
      has_kia_book: c.has_kia_book,
      immunizations: iList,
      immunization_counts: immunizationCounts(iList),
    };
  });

  const q = (query.q ?? "").trim().toLowerCase();
  const filter = query.filter ?? "all";
  const filtered = all.filter((c) => {
    if (filter === "missed" && c.immunization_counts.missed === 0) return false;
    if (filter === "incomplete" && c.immunization_counts.missed === 0 && c.immunization_counts.due === 0) return false;
    if (!q) return true;
    return `${c.child_name ?? ""} ${c.mother_name ?? ""} ${c.child_alias ?? ""} ${c.rt_rw ?? ""}`.toLowerCase().includes(q);
  });

  const page = paginate(filtered, query.page ?? 1, Math.min(15, Math.max(1, query.perPage ?? 10)));
  return {
    children: page.items,
    pagination: {
      page: page.page, perPage: page.perPage, totalPages: page.totalPages,
      total: page.total, from: page.from, to: page.to,
    },
    totals: {
      all: all.length,
      with_missed: all.filter((c) => c.immunization_counts.missed > 0).length,
      incomplete: all.filter((c) => c.immunization_counts.missed > 0 || c.immunization_counts.due > 0).length,
      immunization: immunizationCounts(immunizations),
    },
  };
}
