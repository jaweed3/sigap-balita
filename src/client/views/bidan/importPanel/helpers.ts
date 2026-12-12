/**
 * Helper murni panel impor: label status, hitungan ringkasan, periode,
 * dan klasifikasi jenis file. Diekspor ulang dari ImportPanel.tsx agar
 * importer lama tetap bekerja.
 */

export const IMPORT_STATUS_LABEL: Record<string, string> = {
  UPLOADED: "Menunggu konfirmasi bidan",
  NEEDS_ATTENTION: "Perlu perhatian — ada baris ditolak",
  VALIDATING: "Sedang divalidasi…",
  CONFIRMED: "Terkonfirmasi — siap dipindai agen",
  IMPORTED: "Terkonfirmasi — siap dipindai agen",
};

/** Sufiks hitungan ramah atas accepted: sudah ada / diperbarui / duplikat dilewati / konflik catatan bidan. */
export function importCountsSuffix(c: {
  unchanged?: number;
  updated?: number;
  duplicates?: number;
  conflicts?: number;
  unchanged_count?: number;
  updated_count?: number;
  duplicates_count?: number;
  conflicts_count?: number;
}): string {
  const unchanged = c.unchanged ?? c.unchanged_count ?? 0;
  const updated = c.updated ?? c.updated_count ?? 0;
  const duplicates = c.duplicates ?? c.duplicates_count ?? 0;
  const conflicts = c.conflicts ?? c.conflicts_count ?? 0;
  const parts: string[] = [];
  if (unchanged > 0) parts.push(`sudah ada ${unchanged}`);
  if (updated > 0) parts.push(`diperbarui ${updated}`);
  if (duplicates > 0) parts.push(`duplikat dilewati ${duplicates}`);
  if (conflicts > 0)
    parts.push(`${conflicts} konflik dengan catatan bidan (tidak ditimpa)`);
  return parts.length > 0 ? ` · ${parts.join(" · ")}` : "";
}

/** Label bulan berjalan YYYY-MM untuk nilai awal pemilih periode. */
export function currentPeriodLabel(at: Date = new Date()): string {
  return `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, "0")}`;
}

const PERIOD_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
export function isValidPeriodText(value: string): boolean {
  return PERIOD_RE.test(value.trim());
}

/**
 * Deteksi periode terbanyak dari isi file (bulk register bb_YYYY_MM atau
 * tanggal ukur) — bidan tidak perlu menebak label periode dari ekspornya.
 */
export function detectPeriodFromText(text: string): string | null {
  const candidates: string[] = [];
  for (const m of text.matchAll(/bb[_\s-]*(\d{4})[_\s-](0[1-9]|1[0-2])/gi)) {
    candidates.push(`${m[1]}-${m[2]}`);
  }
  for (const m of text.matchAll(/\b(20\d{2})-(0[1-9]|1[0-2])-\d{2}\b/g)) {
    candidates.push(`${m[1]}-${m[2]}`);
  }
  for (const m of text.matchAll(/\b\d{1,2}\/(0?[1-9]|1[0-2])\/(20\d{2})\b/g)) {
    candidates.push(`${m[2]}-${m[1].padStart(2, "0")}`);
  }
  if (candidates.length === 0) return null;
  return candidates.sort().at(-1) ?? null;
}

export type ImportFileKind =
  "register" | "children" | "measurements" | "immunizations";

/**
 * Kenali jenis satu file dari baris header (atau nama file untuk .xlsx yang
 * isinya tidak terbaca sebagai teks) agar paket file bisa langsung dipetakan
 * tanpa bidan memilih mode lebih dulu.
 */
export function classifyImportFile(
  name: string,
  headText: string,
): ImportFileKind | null {
  const header = (
    headText.split(/\r?\n/).find((l) => l.trim() !== "") ?? ""
  ).toLowerCase();
  const byName = name.toLowerCase();
  const fromText = (): ImportFileKind | null => {
    if (!header) return null;
    if (/bb[_\s-]*\d{4}|berat[_\s-]*\d{4}/.test(header)) return "register";
    if (
      /(antigen|vaksin|imunisasi)/.test(header) &&
      /(status|dose|jatuh|diberikan|tanggal)/.test(header) &&
      !/(bb[_\s-]*\d{4})/.test(header)
    )
      return "immunizations";
    if (
      /(berat|weight|timbang)/.test(header) &&
      /(tanggal|measured|periode|period|bulan)/.test(header)
    )
      return "measurements";
    if (
      /(nama[\s_]*(anak|balita|bayi)|child_name|alias|tanggal[\s_]*lahir)/.test(
        header,
      )
    )
      return "children";
    return null;
  };
  const fromName = (): ImportFileKind | null => {
    if (/(register|buku|format[\s_-]*2)/.test(byName)) return "register";
    if (/(imunisasi|vaksin|immunization)/.test(byName)) return "immunizations";
    if (/(timbang|ukur|measurement|measurements|bb)/.test(byName))
      return "measurements";
    if (/(anak|child|balita)/.test(byName)) return "children";
    return null;
  };
  return fromText() ?? fromName();
}

export const IMPORT_STATUS_TONE: Record<string, string> = {
  UPLOADED: "chip-amber",
  NEEDS_ATTENTION: "chip-amber",
  VALIDATING: "chip-grey",
  CONFIRMED: "chip-teal",
  IMPORTED: "chip-teal",
};
