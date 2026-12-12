import {
  kaderStatusGroup,
  taskTiming,
  type KaderTaskLike,
} from "../../../shared/kaderSummary";

/** Selector murni daftar tugas kader — diuji unit, UI hanya me-render hasilnya. */
export type KaderStatusFilter =
  | "all"
  | "actionable"
  | "assigned"
  | "in_progress"
  | "rescheduled"
  | "escalated"
  | "done"
  | "overdue";

export interface KaderTaskFilter {
  q?: string;
  rt?: string;
  status?: KaderStatusFilter;
  /** Referensi tanggal untuk filter overdue (default: hari ini). */
  todayIso?: string;
}

export function kaderStatusMatches(
  taskOrStatus: string | KaderTaskLike,
  filter: KaderStatusFilter,
  todayIso?: string,
): boolean {
  const status =
    typeof taskOrStatus === "string" ? taskOrStatus : taskOrStatus.status;
  if (filter === "all") return true;
  if (filter === "overdue")
    return (
      typeof taskOrStatus === "object" &&
      taskTiming(taskOrStatus, todayIso).isOverdue
    );
  if (filter === "assigned") return status === "ASSIGNED";
  if (filter === "in_progress") return status === "IN_PROGRESS";
  return kaderStatusGroup(status) === filter;
}

export function filterKaderTasks(tasks: any[], f: KaderTaskFilter = {}): any[] {
  const q = (f.q ?? "").trim().toLowerCase();
  const status = f.status ?? "all";
  return tasks.filter((t) => {
    if (!kaderStatusMatches(t, status, f.todayIso)) return false;
    if (f.rt && f.rt !== "ALL" && t.rt_rw !== f.rt) return false;
    if (!q) return true;
    return `${t.child_name ?? ""} ${t.mother_name ?? ""} ${t.rt_rw ?? ""} ${t.dasawisma ?? ""}`
      .toLowerCase()
      .includes(q);
  });
}

export interface KaderRtGroup {
  rt_rw: string;
  tasks: any[];
}

/** Kelompokkan per RT (urutan RT naik); urutan dalam grup tetap urutan server (prioritas). */
export function groupTasksByRt(tasks: any[]): KaderRtGroup[] {
  const map = new Map<string, any[]>();
  for (const t of tasks) {
    const rt = t.rt_rw ?? "—";
    const arr = map.get(rt) ?? [];
    arr.push(t);
    map.set(rt, arr);
  }
  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([rt_rw, ts]) => ({ rt_rw, tasks: ts }));
}

export function uniqueRtList(tasks: any[], extra: string[] = []): string[] {
  return [
    ...new Set([
      ...extra,
      ...tasks.map((t) => t.rt_rw as string).filter(Boolean),
    ]),
  ].sort();
}
