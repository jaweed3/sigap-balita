import {
  evaluationCounts,
  getAgentRun,
  latestCycle,
  listCycles,
  listReferralsForCycle,
  listTaskOutcomes,
  listTasksForCycle,
  listToolCalls,
} from "../../repositories/cycles";
import {
  listChildren,
  listImmunizations,
  listMeasurements,
} from "../../repositories/children";
import { findPosyandu } from "../../repositories/posyandus";
import { listMessages } from "../../repositories/messages";
import { immunizationCounts } from "../../domain/growth";
import { describeToolCall, flagBreakdown } from "../../domain/agentTrace";
import {
  kaderRtLoad,
  rtCoverageDrop,
  taskContextLine,
} from "../../../shared/agentContext";
import {
  findUserById,
  listKaderAssignments,
  type UserRow,
} from "../../repositories/users";
import { enrichReferral, parse, toAuditTrail } from "./shared";

/** Total imunisasi satu workspace (untuk badge menu Vaksinasi). */
function immunizationTotals(posyanduId: string) {
  const all = listImmunizations(posyanduId);
  const byChild = new Map<string, number>();
  for (const im of all) {
    if (im.dose_status === "MISSED")
      byChild.set(im.child_id, (byChild.get(im.child_id) ?? 0) + 1);
  }
  return { ...immunizationCounts(all), children_with_missed: byChild.size };
}

export function getSummary(user: UserRow) {
  const cycle = latestCycle(user.posyandu_id);
  if (!cycle)
    return {
      posyandu: null,
      cycle: null,
      summary: null,
      tasks: [],
      referrals: [],
      referral_counts: null,
      immunization_totals: null,
      flag_breakdown: [],
      audit_trail: [],
      agentRun: null,
      toolCalls: [],
      agent_brief: null,
    };
  const agentRun = cycle.agent_run_id ? getAgentRun(cycle.agent_run_id) : null;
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
    rt_drop: rtCoverageDrop(
      listChildren(user.posyandu_id),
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
  return {
    // Tujuan rujukan yang jelas di UI: selalu ke Puskesmas binaan posyandu ini.
    posyandu: posyandu
      ? {
          id: posyandu.id,
          name: posyandu.name,
          village: posyandu.village,
          puskesmas_name: posyandu.puskesmas_name,
        }
      : null,
    cycle: { ...cycle, summary: parse(cycle.summary) },
    summary: parse(cycle.summary),
    tasks,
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
    // Ringkasan "kenapa anak masuk daftar" + jejak audit untuk halaman Jejak Agen.
    flag_breakdown: flagBreakdown(tasks),
    audit_trail: toAuditTrail(user.posyandu_id),
    agentRun: agentRun
      ? {
          ...agentRun,
          input_summary: parse(agentRun.input_summary),
          output_summary: parse(agentRun.output_summary),
        }
      : null,
    // Tiap langkah tool call diterjemahkan server menjadi judul/fakta bahasa polos.
    toolCalls: agentRun
      ? listToolCalls(agentRun.id).map((tc) => {
          const out = parse(tc.output_summary) ?? {};
          return {
            ...tc,
            output_summary: out,
            step: describeToolCall(tc.tool_name, out, {
              taskCount: tasks.length,
              referralPending: referrals.filter(
                (r) => r.status === "PENDING_MIDWIFE_APPROVAL",
              ).length,
            }),
          };
        })
      : [],
    messages: listMessages(user.posyandu_id),
    agent_brief,
  };
}

export function getEvaluation(user: UserRow) {
  const cycle = latestCycle(user.posyandu_id);
  if (!cycle) return { counts: [], outcomes: [], task_outcomes: [] };
  return {
    ...evaluationCounts(cycle.id),
    task_outcomes: listTaskOutcomes(cycle.id),
  };
}
