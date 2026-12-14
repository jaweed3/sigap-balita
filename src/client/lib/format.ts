import type { OutcomeCode } from "../../shared/types";
import { OUTCOME_LABELS } from "../../shared/types";

export function parseJson(v: unknown): any {
  if (typeof v !== "string") return v;
  try {
    return JSON.parse(v);
  } catch {
    return v;
  }
}

export function ageLabel(dob: string | Date): string {
  const b =
    dob instanceof Date
      ? dob
      : new Date(String(dob).slice(0, 10) + "T00:00:00Z");
  const at = new Date("2026-11-28T00:00:00Z");
  let months =
    (at.getUTCFullYear() - b.getUTCFullYear()) * 12 +
    (at.getUTCMonth() - b.getUTCMonth());
  if (at.getUTCDate() < b.getUTCDate()) months--;
  const y = Math.floor(months / 12);
  const m = months % 12;
  return y > 0 ? `${y} th ${m} bl` : `${m} bl`;
}

export const TASK_STATUS_LABEL: Record<string, string> = {
  PENDING_MIDWIFE_APPROVAL: "Menunggu Persetujuan",
  APPROVED: "Siap Dikirim",
  DRAFT: "Ditunda",
  ASSIGNED: "Belum Dikunjungi",
  IN_PROGRESS: "Sedang Dikunjungi",
  COMPLETED: "Selesai",
  ESCALATED: "Eskalasi ke Bidan",
  RESCHEDULED: "Dijadwalkan Ulang",
  CLOSED: "Ditutup",
};

export const TASK_STATUS_TONE: Record<string, string> = {
  PENDING_MIDWIFE_APPROVAL: "amber",
  APPROVED: "teal",
  DRAFT: "grey",
  ASSIGNED: "amber",
  IN_PROGRESS: "violet",
  COMPLETED: "green",
  ESCALATED: "red",
  RESCHEDULED: "amber",
  CLOSED: "grey",
};

/**
 * Nama tampilan anak: nama asli anak adalah judul utama.
 * `child_alias` (BAL-004) hanya kode register kecil — bukan nama anak.
 */
export function childDisplayName(
  c:
    | { child_name?: string | null; child_alias?: string | null }
    | null
    | undefined,
): string {
  const name = c?.child_name?.trim();
  if (name && name !== c?.child_alias) return name;
  // Alias register (BAL-xxx) adalah urusan backend — jangan pernah tampil ke user.
  return "Anak";
}

/** Label ibu: "Ibu Diah" bila nama ibu ada, selain itu nama anak. */
export function motherLabel(c: {
  mother_name?: string | null;
  child_name?: string | null;
  child_alias?: string | null;
}): string {
  return c.mother_name?.trim()
    ? `Ibu ${c.mother_name.trim()}`
    : childDisplayName(c);
}

/**
 * Tampilkan tanggal saja (YYYY-MM-DD).
 * Eden treaty me-revive string "2026-01-04" menjadi object Date,
 * jadi jangan render mentah — akan tampil sebagai string Date JS.
 */
export function fmtDateOnly(v: unknown): string {
  if (v === null || v === undefined || v === "") return "";
  if (v instanceof Date) {
    const y = v.getFullYear(),
      m = String(v.getMonth() + 1).padStart(2, "0"),
      d = String(v.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  return String(v).slice(0, 10);
}

/**
 * Tanggal + jam bahasa Indonesia, mis. "12 Des 09.41" — untuk log WA, di mana
 * jam balasan/kirim adalah informasi operasional, bukan sekadar tanggal.
 * Eden treaty bisa me-revive ISO string menjadi Date, jadi tangani keduanya.
 */
export function fmtDateTimeId(v: unknown): string {
  if (v === null || v === undefined || v === "") return "";
  const d = v instanceof Date ? v : new Date(String(v));
  if (Number.isNaN(d.getTime()))
    return String(v).slice(0, 16).replace("T", " ");
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
}

/** "2026-11" → "November 2026"; label yang tak dikenal dibiarkan apa adanya. */
export function periodLabelHuman(label: string | null | undefined): string {
  if (!label) return "";
  const m = /^(\d{4})-(\d{2})$/.exec(label.trim());
  if (!m) return label;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, 1));
  return new Intl.DateTimeFormat("id-ID", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(d);
}

/** Persen bahasa Indonesia: 93.8 → "93,8". */
export function percentId(v: number | string | null | undefined): string {
  if (v == null || v === "") return "—";
  const n = typeof v === "number" ? v : Number(v);
  if (Number.isNaN(n)) return String(v);
  return new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 }).format(n);
}

/** Formatting delta berat dari assessment backend (murni tampilan). */
export function fmtDelta(d: number): string {
  return `${d > 0 ? "+" : ""}${d.toFixed(2)} kg`;
}

export const REFERRAL_STATUS_LABEL: Record<string, string> = {
  PENDING_MIDWIFE_APPROVAL: "1 · Kandidat — menunggu keputusan bidan",
  APPROVED: "2 · Disetujui bidan — siap dikirim",
  SENT: "3 · Terkirim ke Puskesmas",
  RESOLVED: "4 · Selesai — sudah ditangani",
  REJECTED: "Ditolak — tidak dirujuk",
};

export const REFERRAL_STATUS_TONE: Record<string, string> = {
  PENDING_MIDWIFE_APPROVAL: "amber",
  APPROVED: "teal",
  SENT: "violet",
  RESOLVED: "green",
  REJECTED: "grey",
};

export const IMMUNIZATION_STATUS_LABEL: Record<string, string> = {
  GIVEN: "Sudah vaksin",
  DUE: "Belum — terjadwal",
  MISSED: "Terlewat",
};

export const TOOL_NAME_LABEL: Record<string, string> = {
  import_source_exports: "Impor register Posyandu & e-PPGBM",
  get_register_overview: "Periksa keadaan register",
  compute_skdn: "Hitung SKDN (S/K/D/N)",
  scan_missing_services: "Pindai layanan terlewat (timbang, BB, imunisasi)",
  get_child_history: "Telusuri riwayat balita",
  get_coverage_by_rt: "Periksa cakupan per RT",
  get_kader_workload: "Periksa beban kader",
  draft_household_brief: "Susun brief kunjungan SAJI",
  build_home_visit_queue: "Susun prioritas antrean kunjungan",
  request_midwife_approval: "Siapkan antrean untuk persetujuan bidan",
  llm_orchestration: "Model bahasa mengorkestrasi",
};

export function taskStatusLabel(status: string): string {
  return TASK_STATUS_LABEL[status] ?? status;
}

export function taskStatusTone(status: string): string {
  return TASK_STATUS_TONE[status] ?? "grey";
}

export function outcomeLabel(code: string): string {
  return OUTCOME_LABELS[code as OutcomeCode] ?? code;
}

export function priorityTier(score: number): { label: string; tone: string } {
  if (score >= 45) return { label: `Prioritas Tinggi (${score})`, tone: "red" };
  if (score >= 25)
    return { label: `Prioritas Sedang (${score})`, tone: "amber" };
  return { label: `Prioritas (${score})`, tone: "grey" };
}

/** Label pendek kode pindaian untuk chip alasan di daftar tugas (bidan & kader). */
export const FLAG_LABELS: Record<string, string> = {
  ABSENT_CURRENT: "Tidak ditimbang bulan ini",
  ABSENT_STREAK: "Absen beruntun",
  WEIGHT_NOT_UP: "BB tidak naik",
  IMMUNIZATION_MISSED: "Imunisasi terlewat",
  SOURCE_MARKER_BGM: "Penanda BGM · review bidan",
  AGE_UNDER_12MO: "Usia < 12 bln",
};
