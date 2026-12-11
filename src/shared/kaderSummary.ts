import type { OutcomeCode } from "./types";

/**
 * Logika murni ringkasan & transisi kader — dipakai server (DTO summary)
 * dan client (selector daftar), dan bisa diuji unit tanpa DB.
 * Kader tidak menyetujui tugasnya sendiri: kelompok status di sini hanya
 * untuk *menampilkan* antrean miliknya, bukan mengubah keputusan bidan.
 */
export interface KaderTaskLike {
  id: string;
  status: string;
  rt_rw?: string | null;
  priority_score?: number | null;
  child_name?: string | null;
  mother_name?: string | null;
}

export type KaderStatusGroup =
  "actionable" | "rescheduled" | "escalated" | "done" | "other";

/** Status yang masih bisa ditindaklanjuti kader dari daftar Hari Ini. */
export function kaderStatusGroup(status: string): KaderStatusGroup {
  if (status === "ASSIGNED" || status === "IN_PROGRESS") return "actionable";
  if (status === "RESCHEDULED") return "rescheduled";
  if (status === "ESCALATED") return "escalated";
  if (status === "COMPLETED" || status === "CLOSED") return "done";
  return "other";
}

/** Kader hanya boleh memulai kunjungan untuk tugas yang belum dikerjakan, atau yang dijadwalkan ulang. */
export function canStartKaderTask(status: string): boolean {
  return status === "ASSIGNED" || status === "RESCHEDULED";
}

/** Outcome yang wajib disertai catatan agar bidan bisa menindaklanjuti. */
export const NOTES_REQUIRED_OUTCOMES: OutcomeCode[] = [
  "DANGER_SIGN",
  "REFUSED",
  "MOVED",
  "CHILD_SICK",
];

export function outcomeRequiresNotes(code: OutcomeCode): boolean {
  return NOTES_REQUIRED_OUTCOMES.includes(code);
}

export interface KaderSummaryCounts {
  total: number;
  todo: number;
  in_progress: number;
  rescheduled: number;
  escalated: number;
  done: number;
}

export interface KaderRtCount {
  rt_rw: string;
  total: number;
  todo: number;
  rescheduled: number;
  escalated: number;
  done: number;
}

export interface KaderTaskSummary {
  counts: KaderSummaryCounts;
  by_rt: KaderRtCount[];
  top_priorities: Array<{
    id: string;
    child_name: string | null;
    mother_name: string | null;
    rt_rw: string | null;
    priority_score: number;
    status: string;
  }>;
}

export function summarizeKaderTasks(
  tasks: KaderTaskLike[],
  assignmentRts: string[] = [],
): KaderTaskSummary {
  const counts: KaderSummaryCounts = {
    total: tasks.length,
    todo: 0,
    in_progress: 0,
    rescheduled: 0,
    escalated: 0,
    done: 0,
  };
  const byRt = new Map<string, KaderRtCount>();
  const ensureRt = (rt: string) => {
    let row = byRt.get(rt);
    if (!row) {
      row = {
        rt_rw: rt,
        total: 0,
        todo: 0,
        rescheduled: 0,
        escalated: 0,
        done: 0,
      };
      byRt.set(rt, row);
    }
    return row;
  };
  for (const rt of assignmentRts) ensureRt(rt);

  for (const t of tasks) {
    const group = kaderStatusGroup(t.status);
    const row = ensureRt(t.rt_rw ?? "—");
    row.total += 1;
    if (t.status === "ASSIGNED") {
      counts.todo += 1;
      row.todo += 1;
    } else if (t.status === "IN_PROGRESS") {
      counts.in_progress += 1;
      row.todo += 1;
    } else if (group === "rescheduled") {
      counts.rescheduled += 1;
      row.rescheduled += 1;
    } else if (group === "escalated") {
      counts.escalated += 1;
      row.escalated += 1;
    } else if (group === "done") {
      counts.done += 1;
      row.done += 1;
    }
  }

  const actionable = tasks.filter((t) => {
    const g = kaderStatusGroup(t.status);
    return g === "actionable" || g === "rescheduled";
  });
  const top_priorities = [...actionable]
    .sort((a, b) => (b.priority_score ?? 0) - (a.priority_score ?? 0))
    .slice(0, 3)
    .map((t) => ({
      id: t.id,
      child_name: t.child_name ?? null,
      mother_name: t.mother_name ?? null,
      rt_rw: t.rt_rw ?? null,
      priority_score: t.priority_score ?? 0,
      status: t.status,
    }));

  return {
    counts,
    by_rt: [...byRt.values()].sort((a, b) => a.rt_rw.localeCompare(b.rt_rw)),
    top_priorities,
  };
}
