import type { AbsenceReasonCode, OutcomeCode } from "@shared/types";

export const ABSENCE_REASON_CODES_FOR_CHECK = [
  "WORK",
  "DISTANCE_NO_ESCORT",
  "CHILD_SICK_OR_SLEEP",
  "FORGOT_SCHEDULE",
  "THOUGHT_COMPLETE",
  "SERVICE_EXPERIENCE",
  "OTHER",
] as const satisfies readonly AbsenceReasonCode[];

/** Outcome yang menanyakan alasan ibu tidak datang saat hari buka. */
export function outcomeAsksAbsenceReason(code: OutcomeCode): boolean {
  return (
    code === "VISITED_BRING_CHILD" ||
    code === "VISITED_IMMUNIZATION_SCHEDULE" ||
    code === "RESCHEDULE_PARENT_CHOICE"
  );
}

/** Outcome yang menanyakan tanggal janji (datang ke posyandu/pustu, imunisasi kejar, atau kunjungan ulang). */
export function outcomeAsksPromisedDate(code: OutcomeCode): boolean {
  return (
    code === "VISITED_BRING_CHILD" ||
    code === "VISITED_IMMUNIZATION_SCHEDULE" ||
    code === "RESCHEDULE_PARENT_CHOICE" ||
    code === "CHILD_SICK" ||
    code === "HOUSE_EMPTY"
  );
}

function parseDateOnly(value?: string | null): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((value ?? "").trim());
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const utc = Date.UTC(y, mo - 1, d);
  const dt = new Date(utc);
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== mo - 1 ||
    dt.getUTCDate() !== d
  )
    return null;
  return utc;
}

/** Selisih hari tanggal (b-a) dari string YYYY-MM-DD; null bila salah format. */
export function diffDateDays(
  a?: string | null,
  b?: string | null,
): number | null {
  const ta = parseDateOnly(a);
  const tb = parseDateOnly(b);
  if (ta == null || tb == null) return null;
  return Math.round((ta - tb) / 86_400_000);
}

/** Tanggal janji wajar: tanggal nyata, tidak di masa lalu, maksimal 90 hari ke depan. */
export function isValidPromisedDate(
  value?: string | null,
  todayIso?: string,
): boolean {
  if (!value) return false;
  const today = todayIso ?? new Date().toISOString().slice(0, 10);
  const diff = diffDateDays(value, today);
  return diff != null && diff >= 0 && diff <= 90;
}

export interface TaskTimingInfo {
  /** Hari sejak tugas dikirim (assigned_at/created_at) sampai todayIso. */
  daysOpen: number | null;
  promisedDate: string | null;
  /** Janji (bila ada) sudah lewat hari ini. */
  promisePassed: boolean;
  /** Tugas aktif yang sudah lewat janji ATAU terbuka >= OVERDUE_OPEN_DAYS hari. */
  isOverdue: boolean;
  overdueDays: number;
}

export const OVERDUE_OPEN_DAYS = 7;
const OPEN_STATUSES = new Set(["ASSIGNED", "IN_PROGRESS", "RESCHEDULED"]);

/** Penilaian umur tugas untuk badge kader & daftar overdue bidan. */
export function taskTiming(
  task: {
    status?: string | null;
    assigned_at?: string | null;
    created_at?: string | null;
    promised_date?: string | null;
  },
  todayIso?: string,
): TaskTimingInfo {
  const today = todayIso ?? new Date().toISOString().slice(0, 10);
  const ref = (task.assigned_at ?? task.created_at ?? "").slice(0, 10);
  const daysOpen = diffDateDays(today, ref || null);
  const promisedDate = task.promised_date?.slice(0, 10) || null;
  const promiseDiff = promisedDate ? diffDateDays(today, promisedDate) : null;
  const promisePassed = promiseDiff != null && promiseDiff > 0;
  const open = OPEN_STATUSES.has(String(task.status ?? ""));
  const isOverdue =
    open &&
    (promisePassed || (daysOpen != null && daysOpen >= OVERDUE_OPEN_DAYS));
  const overdueDays = promisePassed
    ? (promiseDiff ?? 0)
    : daysOpen != null && daysOpen >= OVERDUE_OPEN_DAYS
      ? daysOpen
      : 0;
  return { daysOpen, promisedDate, promisePassed, isOverdue, overdueDays };
}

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
  assigned_at?: string | null;
  created_at?: string | null;
  /** Tanggal janji dari outcome terakhir (datang/kunjungan ulang), bila ada. */
  promised_date?: string | null;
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

/**
 * Status tugas setelah outcome dicatat. Satu sumber aturan untuk server dan
 * klien: klien memakainya untuk pembaruan optimistis saat hasil masuk antrean
 * offline, server memakainya untuk transisi kanonis.
 */
export function taskStatusForOutcome(code: OutcomeCode): string {
  if (code === "DANGER_SIGN") return "ESCALATED";
  if (code === "HOUSE_EMPTY" || code === "CHILD_SICK" || code === "REFUSED")
    return "RESCHEDULED";
  return "COMPLETED";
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
  /** Tugas aktif yang lewat tanggal janji, atau terbuka >=7 hari sejak dikirim. */
  overdue: number;
}

export interface KaderRtCount {
  rt_rw: string;
  total: number;
  todo: number;
  rescheduled: number;
  escalated: number;
  done: number;
  overdue: number;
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
  todayIso?: string,
): KaderTaskSummary {
  const counts: KaderSummaryCounts = {
    total: tasks.length,
    todo: 0,
    in_progress: 0,
    rescheduled: 0,
    escalated: 0,
    done: 0,
    overdue: 0,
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
        overdue: 0,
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
    if (taskTiming(t, todayIso).isOverdue) {
      counts.overdue += 1;
      row.overdue += 1;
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
