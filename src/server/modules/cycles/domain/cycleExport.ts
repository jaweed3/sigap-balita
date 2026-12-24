/**
 * Pembangun CSV hasil kunjungan satu siklus (Fondasi Tahap 6).
 *
 * Murni & deterministik: urutan baris adalah urutan dari repository
 * (RT, alias, waktu tugas) dan isi file hanya berasal dari baris itu —
 * siklus yang sama selalu menghasilkan file yang sama (idempoten),
 * tanpa timestamp pembuatan di dalam isi.
 *
 * Privasi: hanya alias anak yang ikut (tanpa NIK, tanpa nomor telepon,
 * tanpa nama ibu). Kolom mengikuti daftar kebutuhan ekspor Tahap 6.
 */
export interface CycleExportSourceRow {
  child_alias: string;
  rt_rw: string;
  dasawisma: string | null;
  kader_label: string | null;
  /** JSON string dari DB (`[{code, detail}]`) atau array yang sudah ter-parse. */
  reason_flags: unknown;
  priority_score: number;
  task_status: string;
  outcome_code: string | null;
  outcome_at: string | null;
  referral_status: string | null;
  referral_reason: string | null;
}

export const CYCLE_EXPORT_COLUMNS = [
  "child_alias",
  "rt_rw",
  "dasawisma",
  "kader",
  "reason_codes",
  "priority_score",
  "task_status",
  "outcome_code",
  "outcome_at",
  "referral_status",
  "referral_reason",
] as const;

/** Kode alasan flag dari `reason_flags` DB — item bukan objek berkode diabaikan. */
export function exportReasonCodes(reasonFlags: unknown): string {
  let parsed: unknown = reasonFlags;
  if (typeof reasonFlags === "string") {
    try {
      parsed = JSON.parse(reasonFlags);
    } catch {
      return "";
    }
  }
  if (!Array.isArray(parsed)) return "";
  return parsed
    .map((item) => {
      if (typeof item === "string") return item;
      if (item && typeof item === "object" && "code" in item) {
        const code = (item as { code?: unknown }).code;
        return typeof code === "string" ? code : "";
      }
      return "";
    })
    .filter(Boolean)
    .join("; ");
}

/**
 * Netralkan formula injection: sel yang (sesudah spasi/tab awal) diawali
 * =, +, -, @, |, atau % akan dieksekusi sebagai formula oleh spreadsheet
 * saat CSV dibuka. Awali dengan apostrof agar tampil sebagai teks.
 */
export function csvFormulaSafe(value: string): string {
  const first = value.replace(/^[\t\r ]+/, "").charAt(0);
  return /^[=+\-@|%]/.test(first) ? `'${value}` : value;
}

/** Escape sel CSV RFC 4180 + anti formula-injection: kutip bila ada koma, kutip ganda, atau baris baru. */
export function csvEscape(value: string | number | null | undefined): string {
  const text = csvFormulaSafe(value == null ? "" : String(value));
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Satu siklus tanpa tugas menghasilkan header saja. */
export function buildCycleExportCsv(rows: CycleExportSourceRow[]): string {
  const lines = [CYCLE_EXPORT_COLUMNS.join(",")];
  for (const r of rows) {
    lines.push(
      [
        csvEscape(r.child_alias),
        csvEscape(r.rt_rw),
        csvEscape(r.dasawisma),
        csvEscape(r.kader_label),
        csvEscape(exportReasonCodes(r.reason_flags)),
        csvEscape(r.priority_score),
        csvEscape(r.task_status),
        csvEscape(r.outcome_code),
        csvEscape(r.outcome_at),
        csvEscape(r.referral_status),
        csvEscape(r.referral_reason),
      ].join(","),
    );
  }
  return lines.join("\n") + "\n";
}

export interface CycleExportResult {
  csv: string;
  filename: string;
  rowCount: number;
}

/** Nama file ekspor dari label periode — hanya [0-9A-Za-z-] yang dipertahankan. */
export function cycleExportFilename(periodLabel: string): string {
  const safe = periodLabel.replace(/[^0-9A-Za-z-]/g, "") || "siklus";
  return `hasil-kunjungan-${safe}.csv`;
}
