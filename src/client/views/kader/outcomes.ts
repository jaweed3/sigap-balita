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

/**
 * Status tugas yang benar-benar selesai. RESCHEDULED dan ESCALATED bukan
 * "selesai": yang pertama masih bisa dikunjungi ulang kader, yang kedua
 * menunggu keputusan bidan — keduanya harus tetap terlihat di Hari Ini.
 */
export function isDoneStatus(status: string): boolean {
  return ["COMPLETED", "CLOSED"].includes(status);
}

/** Tugas yang masih bisa kader kerjakan sekarang (termasuk kunjungan ulang). */
export function isActionableStatus(status: string): boolean {
  return ["ASSIGNED", "IN_PROGRESS", "RESCHEDULED"].includes(status);
}
