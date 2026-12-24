/**
 * Validasi baris impor CSV (Fondasi Tahap 1) — fungsi murni tanpa DB.
 *
 * Baris buruk tidak menggagalkan impor: validator mengembalikan kode +
 * pesan per baris yang dicatat pemanggil ke `import_row_errors`, persis
 * seperti baris dengan alias tak dikenal / anak ganda.
 */
export interface ImportRowIssue {
  code: string;
  message: string;
}

/** Tanggal kalender nyata dalam format YYYY-MM-DD (menolak 2026-02-31 dsb). */
export function isValidIsoDate(value: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!m) return false;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

/**
 * Ambang penolakan impor utuh (halaman Validasi Impor): proporsi baris
 * ditolak yang masih wajar untuk kotoran data normal adalah kecil;
 * melewati ambang berarti file ekspornya yang salah (bulan/format
 * berbeda), bukan sekadar baris kotor — bidan disuruh merevisi file
 * di sumbernya, bukan mengkonfirmasi data yang separuhnya rusak.
 */
export const IMPORT_OVERALL_REJECT_RATIO_MAX = 0.1;
export const IMPORT_FILE_REJECT_RATIO_MAX = 0.2;

export interface ImportFileCounts {
  file: string;
  accepted: number;
  rejected: number;
  /** Baris yang sudah ada di data (duplikat impor ulang) — di luar threshold. */
  duplicates?: number;
}

export interface ImportThresholdResult {
  blocked: boolean;
  reason: string | null;
}

function pct(numerator: number, denominator: number): number {
  return denominator === 0
    ? 0
    : Math.round((numerator / denominator) * 1000) / 10;
}

/** Evaluasi murni dari hitungan per file (files_meta impor). */
export function evaluateImportThreshold(
  files: ImportFileCounts[],
): ImportThresholdResult {
  const totalAccepted = files.reduce((s, f) => s + f.accepted, 0);
  const totalRejected = files.reduce((s, f) => s + f.rejected, 0);
  const totalDuplicates = files.reduce((s, f) => s + (f.duplicates ?? 0), 0);
  // Duplikat (impor ulang file yang sama) TIDAK dihitung: data sudah ada di
  // sistem, bukan kerusakan file. Mengunggah ulang file yang benar tidak
  // boleh berujung "impor ditolak" — cukup dilaporkan sebagai sudah tercatat.
  const total = totalAccepted + totalRejected;
  if (total === 0 && totalDuplicates === 0) {
    return {
      blocked: true,
      reason: "Tidak ada baris data yang bisa dibaca dari ketiga file.",
    };
  }
  if (total === 0) {
    // Semua baris duplikat: tidak ada yang ditambahkan, tidak ada yang salah.
    return { blocked: false, reason: null };
  }
  const children = files.find((f) => f.file === "children.csv");
  if (children && children.accepted === 0 && children.rejected > 0) {
    return {
      blocked: true,
      reason:
        "Tidak ada satu pun data anak yang diterima — periksa kembali file anaknya lalu unggah ulang.",
    };
  }
  for (const f of files) {
    const fileTotal = f.accepted + f.rejected;
    if (
      fileTotal > 0 &&
      f.rejected / fileTotal > IMPORT_FILE_REJECT_RATIO_MAX
    ) {
      return {
        blocked: true,
        reason: `${f.file}: ${f.rejected} dari ${fileTotal} baris ditolak (${pct(f.rejected, fileTotal)}%) — melebihi batas 20% per file. Perbaiki file di sumbernya lalu unggah ulang.`,
      };
    }
  }
  if (totalRejected / total > IMPORT_OVERALL_REJECT_RATIO_MAX) {
    return {
      blocked: true,
      reason: `${totalRejected} dari ${total} baris ditolak (${pct(totalRejected, total)}%) — melebihi batas 10% keseluruhan. Perbaiki file di sumbernya lalu unggah ulang.`,
    };
  }
  return { blocked: false, reason: null };
}

/** Label periode bulanan yyyy-mm dengan bulan 01–12. */
export function isValidPeriodLabel(value: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(value.trim());
}

function finiteNumber(value: string | undefined): number | null {
  if (value == null || value.trim() === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export function validateChildImportRow(
  c: Record<string, string>,
  todayIso: string,
): ImportRowIssue | null {
  if (!c.child_alias?.trim()) {
    return { code: "INVALID_CHILD", message: "Alias anak kosong" };
  }
  if (!["L", "P"].includes((c.sex ?? "").trim())) {
    return {
      code: "INVALID_CHILD",
      message: "Jenis kelamin tidak valid (harus L atau P)",
    };
  }
  const dob = (c.date_of_birth ?? "").trim();
  if (!isValidIsoDate(dob)) {
    return {
      code: "INVALID_DATE",
      message: "Tanggal lahir tidak valid (format YYYY-MM-DD, tanggal nyata)",
    };
  }
  if (dob > todayIso) {
    return { code: "INVALID_DATE", message: "Tanggal lahir di masa depan" };
  }
  if (c.birth_weight_kg != null && c.birth_weight_kg.trim() !== "") {
    const bw = finiteNumber(c.birth_weight_kg);
    if (bw === null || bw <= 0 || bw > 10) {
      return {
        code: "INVALID_BIRTH_WEIGHT",
        message: "Berat lahir tidak masuk akal (harus angka 0–10 kg)",
      };
    }
  }
  return null;
}

export function validateMeasurementImportRow(
  m: Record<string, string>,
): ImportRowIssue | null {
  const measuredDate = (m.measured_date ?? "").trim();
  if (!isValidIsoDate(measuredDate)) {
    return {
      code: "INVALID_DATE",
      message:
        "Tanggal penimbangan tidak valid (format YYYY-MM-DD, tanggal nyata)",
    };
  }
  const period = (m.period ?? "").trim();
  if (period !== "" && !isValidPeriodLabel(period)) {
    return {
      code: "INVALID_PERIOD",
      message: "Periode tidak valid (format YYYY-MM)",
    };
  }
  const weight = finiteNumber(m.weight_kg);
  if (weight === null || weight <= 0 || weight >= 100) {
    return {
      code: "INVALID_WEIGHT",
      message: "Berat tidak valid (harus angka > 0 dan < 100 kg)",
    };
  }
  if (m.height_cm != null && m.height_cm.trim() !== "") {
    const height = finiteNumber(m.height_cm);
    if (height === null || height < 20 || height > 200) {
      return {
        code: "INVALID_HEIGHT",
        message: "Tinggi tidak masuk akal (harus angka 20–200 cm)",
      };
    }
  }
  return null;
}

export function validateImmunizationImportRow(
  im: Record<string, string>,
): ImportRowIssue | null {
  if (!im.antigen?.trim()) {
    return { code: "INVALID_ANTIGEN", message: "Jenis vaksin kosong" };
  }
  if (!["GIVEN", "DUE", "MISSED"].includes(im.dose_status)) {
    return { code: "INVALID_STATUS", message: "Status imunisasi tidak valid" };
  }
  for (const [field, label] of [
    ["date_given", "Tanggal diberikan"],
    ["due_date", "Tanggal jatuh tempo"],
  ] as const) {
    const v = (im[field] ?? "").trim();
    if (v !== "" && !isValidIsoDate(v)) {
      return {
        code: "INVALID_DATE",
        message: `${label} tidak valid (format YYYY-MM-DD, tanggal nyata)`,
      };
    }
  }
  return null;
}
