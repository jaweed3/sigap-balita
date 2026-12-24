import {
  getKaderTask,
  getReferralByTaskId,
  latestCycle,
  listKaderTasks,
  listOutcomesByChildForKader,
  listOutcomesByTask,
  listReferralsForCycle,
  listTasksForCycle,
} from "@server/modules/cycles/repository/cycles";
import {
  getChild,
  listChildren,
  listImmunizations,
  listImmunizationsByChild,
  listMeasurements,
  listMeasurementsByChild,
} from "@server/modules/children/repository/children";
import { findPosyandu } from "@server/modules/shared/repository/posyandus";
import { listMessagesByTask } from "@server/modules/messages/repository/messages";
import {
  listKaderAssignmentsByKader,
  type UserRow,
} from "@server/modules/users/repository/users";
import {
  assessMeasurements,
  attentionReasons,
  immunizationCounts,
} from "@server/modules/children/domain/growth";
import { paginate } from "@server/modules/shared/domain/pagination";
import { DomainError } from "@server/modules/shared/service/workflowService";
import { summarizeKaderTasks } from "@shared/kaderSummary";
import {
  enrichReferral,
  parse,
} from "@server/modules/summary/service/summary/shared";

function withParsedFlags(tasks: any[]): any[] {
  return tasks.map((t) => ({
    ...t,
    reason_flags: parse(t.reason_flags) ?? [],
  }));
}

/** Ringkasan Hari Ini kader: hitungan siklus terakhir + wilayah tugasnya. */
export function getKaderSummary(user: UserRow) {
  const cycle = latestCycle(user.posyandu_id);
  const assignments = listKaderAssignmentsByKader(user.id, user.posyandu_id);
  const tasks = listKaderTasks(user.id, user.posyandu_id);
  const posyandu = findPosyandu(user.posyandu_id);
  const assignmentRts = [
    ...new Set(assignments.map((a: any) => a.rt_rw as string)),
  ];
  return {
    posyandu: posyandu
      ? {
          id: posyandu.id,
          name: posyandu.name,
          village: posyandu.village,
          puskesmas_name: posyandu.puskesmas_name,
        }
      : null,
    cycle: cycle
      ? { id: cycle.id, period_label: cycle.period_label, status: cycle.status }
      : null,
    summary: summarizeKaderTasks(tasks, assignmentRts),
    assignments: assignments.map((a: any) => ({
      id: a.id,
      rt_rw: a.rt_rw,
      dasawisma: a.dasawisma,
    })),
    assignment_rts: assignmentRts,
  };
}

/** Brief satu tugas milik kader — 403/404 dijaga di service, bukan di route. */
export function getKaderTaskBrief(user: UserRow, taskId: string) {
  const task = getKaderTask(taskId, user.id, user.posyandu_id);
  if (!task)
    throw new DomainError(403, "Tugas bukan milik Anda atau tidak ditemukan");

  const child = getChild(task.child_id, user.posyandu_id);
  const measurementsAsc = [...listMeasurementsByChild(task.child_id)].sort(
    (a, b) => a.measured_date.localeCompare(b.measured_date),
  );
  const assessed = assessMeasurements(measurementsAsc);
  const immunizations = listImmunizationsByChild(task.child_id);
  const referralRow = getReferralByTaskId(task.id, user.posyandu_id);
  const posyandu = findPosyandu(user.posyandu_id);
  const messages = listMessagesByTask(user.posyandu_id, task.id);

  return {
    task: { ...task, reason_flags: parse(task.reason_flags) ?? [] },
    child: child
      ? {
          id: child.id,
          child_alias: child.child_alias,
          child_name: child.child_name,
          date_of_birth: child.date_of_birth,
          sex: child.sex,
          mother_name: child.mother_name,
          mother_phone: child.mother_phone,
          rt_rw: child.rt_rw,
          dasawisma: child.dasawisma,
          has_kia_book: child.has_kia_book,
          birth_weight_kg: child.birth_weight_kg,
          status: child.status,
        }
      : null,
    measurements: assessed,
    immunizations,
    immunization_counts: immunizationCounts(immunizations),
    outcomes: listOutcomesByTask(task.id, user.posyandu_id),
    previous_outcomes: listOutcomesByChildForKader(
      task.child_id,
      user.id,
      user.posyandu_id,
    ),
    referral: referralRow
      ? enrichReferral(referralRow, posyandu?.puskesmas_name ?? null)
      : null,
    messages,
  };
}

export interface KaderChildrenQuery {
  page?: number;
  perPage?: number;
  q?: string;
  rt?: string;
  status?: "all" | "attention" | "ok";
}

/**
 * Wilayah Saya (read-only): balita di RT wilayah kader ini saja.
 * Bila penugasan kader_assignments kosong, RT diambil dari tugas kader
 * (siklus terakhir + riwayat) agar kader lama tetap bisa memakai halaman ini.
 *
 * Catatan Fase 2C (belum dikerjakan — benchmark dulu): seperti monitor
 * bidan, semua penimbangan/imunisasi posyandu dimuat lalu difilter RT
 * kader di memori. Median seed ±8ms. Bila membesar, filter RT & hitungan
 * didorong ke SQL dan penilaian hanya untuk halaman aktif (lihat
 * childrenMonitoring.ts).
 */
export function getKaderChildren(
  user: UserRow,
  query: KaderChildrenQuery = {},
) {
  const assignments = listKaderAssignmentsByKader(user.id, user.posyandu_id);
  let rts = [...new Set(assignments.map((a: any) => a.rt_rw as string))];
  if (rts.length === 0) {
    const own = listKaderTasks(user.id, user.posyandu_id, { scope: "history" });
    rts = [...new Set(own.map((t: any) => t.rt_rw as string).filter(Boolean))];
  }
  const rtSet = new Set(rts);

  const children = listChildren(user.posyandu_id).filter((c) =>
    rtSet.has(c.rt_rw),
  );
  const measurements = listMeasurements(user.posyandu_id);
  const immunizations = listImmunizations(user.posyandu_id);
  const cycle = latestCycle(user.posyandu_id);
  const tasks = cycle
    ? listTasksForCycle(cycle.id).filter(
        (t: any) => t.assigned_kader_id === user.id,
      )
    : [];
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

  const posyandu = findPosyandu(user.posyandu_id);
  const all = children.map((c) => {
    const mList = measByChild.get(c.id) ?? [];
    const iList = immByChild.get(c.id) ?? [];
    const assessed = assessMeasurements(mList);
    const reasons = attentionReasons({
      measurements: mList,
      immunizations: iList,
      hasActiveTask: taskByChild.has(c.id),
      hasActiveReferral: refByChild.has(c.id),
    });
    const activeTask = taskByChild.get(c.id);
    const activeRef = refByChild.get(c.id);
    return {
      id: c.id,
      child_alias: c.child_alias,
      child_name: c.child_name,
      date_of_birth: c.date_of_birth,
      sex: c.sex,
      mother_name: c.mother_name,
      rt_rw: c.rt_rw,
      dasawisma: c.dasawisma,
      has_kia_book: c.has_kia_book,
      latest_measurement:
        assessed.length > 0 ? assessed[assessed.length - 1] : null,
      prev_measurement:
        assessed.length > 1 ? assessed[assessed.length - 2] : null,
      immunization_counts: immunizationCounts(iList),
      // Array imunisasi penuh sengaja tidak dikirim di list Wilayah Saya
      // (dulu ±18 KB/halaman); halaman ini hanya menampilkan hitungan
      // terlewat — rincian per vaksin ada di brief tugas.
      active_task: activeTask
        ? {
            id: activeTask.id,
            status: activeTask.status,
            priority_score: activeTask.priority_score,
          }
        : null,
      active_referral: activeRef
        ? enrichReferral(activeRef, posyandu?.puskesmas_name ?? null)
        : null,
      needs_attention: reasons.length > 0,
      attention_reasons: reasons,
    };
  });

  const q = (query.q ?? "").trim().toLowerCase();
  const status = query.status ?? "all";
  const filtered = all.filter((c) => {
    if (query.rt && query.rt !== "ALL" && c.rt_rw !== query.rt) return false;
    if (status === "attention" && !c.needs_attention) return false;
    if (status === "ok" && c.needs_attention) return false;
    if (!q) return true;
    return `${c.child_name ?? ""} ${c.mother_name ?? ""} ${c.child_alias ?? ""} ${c.rt_rw ?? ""}`
      .toLowerCase()
      .includes(q);
  });

  const page = paginate(
    filtered,
    query.page ?? 1,
    Math.min(50, Math.max(1, query.perPage ?? 10)),
  );
  return {
    children: page.items,
    pagination: page,
    totals: {
      all: all.length,
      attention: all.filter((c) => c.needs_attention).length,
      ok: all.filter((c) => !c.needs_attention).length,
    },
    rt_list: [...rtSet].sort(),
  };
}

export { withParsedFlags };
