/** Tipe bersama client & server. Tanpa dependensi runtime. */

export type Role = "BIDAN" | "KADER";

export interface PublicUser {
  id: string;
  posyandu_id: string;
  role: Role;
  display_name: string;
  username: string;
}

export interface ChildInput {
  id: string;
  child_alias: string;
  date_of_birth: string;
  sex: string;
  rt_rw: string;
  status: string;
}

export interface MeasurementInput {
  child_id: string;
  measured_date: string;
  period_label: string;
  weight_kg: number;
  status_marker_from_source: string | null;
}

export interface ImmunizationInput {
  child_id: string;
  antigen: string;
  dose_status: string;
  due_date: string | null;
}

export interface ScanFlag {
  child_id: string;
  child_alias: string;
  codes: string[];
  reasons: string[];
  priority_score: number;
  needs_midwife_review: boolean;
}

export const OUTCOME_CODES = [
  "VISITED_BRING_CHILD",
  "VISITED_IMMUNIZATION_SCHEDULE",
  "DANGER_SIGN",
  "HOUSE_EMPTY",
  "MOVED",
  "REFUSED",
  "CHILD_SICK",
  "RESCHEDULE_PARENT_CHOICE",
] as const;

export type OutcomeCode = (typeof OUTCOME_CODES)[number];

/** Label bahasa manusia untuk kode balasan WA ibu (messages.reply_code) — tampil di daftar kader. */
export const PARENT_REPLY_LABELS: Record<string, string> = {
  VISIT_OK: "Ibu bersedia dikunjungi",
  POSYANDU_OK: "Ibu akan datang ke posyandu",
  RESCHEDULE: "Ibu minta jadwal ulang",
  DANGER_SIGN: "Ibu melaporkan tanda bahaya",
  REGISTER_CONFIRMED: "Ibu mengirim data diri via WA",
  PILIH_ANAK: "Ibu sedang memilih balita",
};

export const OUTCOME_LABELS: Record<OutcomeCode, string> = {
  VISITED_BRING_CHILD: "Ditemui — anak akan dibawa ke posyandu",
  VISITED_IMMUNIZATION_SCHEDULE:
    "Ditemui — imunisasi perlu dijadwalkan ke pustu",
  DANGER_SIGN: "Ada tanda bahaya — eskalasi ke bidan",
  HOUSE_EMPTY: "Rumah kosong / tidak ada orang",
  MOVED: "Pindah domisili",
  REFUSED: "Menolak kunjungan",
  CHILD_SICK: "Anak sakit — terjadwal ulang",
  RESCHEDULE_PARENT_CHOICE: "Orang tua memilih jadwal lain",
};
