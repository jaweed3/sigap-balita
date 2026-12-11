import type { OutcomeCode } from "../../../shared/types";

/** Hasil kunjungan yang berarti ibu/balita berhasil ditemui. */
export const MET_OUTCOMES: OutcomeCode[] = [
  "VISITED_BRING_CHILD",
  "VISITED_IMMUNIZATION_SCHEDULE",
  "DANGER_SIGN",
];

/** Hasil kunjungan yang belum berhasil ditemui. */
export const OTHER_OUTCOMES: OutcomeCode[] = [
  "HOUSE_EMPTY",
  "CHILD_SICK",
  "RESCHEDULE_PARENT_CHOICE",
  "MOVED",
  "REFUSED",
];

export type KaderFilter = "todo" | "done";

/** Status tugas yang berarti kunjungan sudah selesai/ditindaklanjuti. */
export function isDoneStatus(status: string): boolean {
  return ["COMPLETED", "ESCALATED", "RESCHEDULED", "CLOSED"].includes(status);
}
