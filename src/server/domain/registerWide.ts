import Papa from "papaparse";
import { DEFAULT_ANTIGENS } from "../../shared/vaccineCatalog";

/**
 * Transformer SATU file register lebar (gaya Format 2 Kemenkes: satu
 * baris per anak, berat bulanan jadi kolom) → tiga tabel tidy yang sama
 * dengan jalur 3 file. Bidan mengisi satu file sesuai buku register;
 * server yang memecahnya — validasi, verdict per baris, dan threshold
 * sesudahnya persis jalur lama.
 *
 * Kolom template (public/template-register.csv):
 *  - identitas: child_alias, child_name, date_of_birth, sex, mother_name,
 *    mother_phone, rt_rw, dasawisma, has_kia_book, birth_weight_kg
 *  - per bulan: bb_YYYY_MM (berat kg), tb_YYYY_MM (tinggi cm, boleh
 *    kosong), ket_YYYY_MM (isi BGM bila di bawah garis merah menurut
 *    sumber; kode N/T/O/B tidak diisi — scanner menurunkannya)
 *  - imunisasi per antigen katalog: <slug>_status (GIVEN/DUE/MISSED),
 *    <slug>_date (tanggal diberikan, YYYY-MM-DD)
 * Bulan yang kolomnya tidak ada / selnya kosong tidak menghasilkan
 * baris penimbangan sama sekali (tidak datang bulan itu).
 */

const MONTH_RE = /^bb_(\d{4})_(\d{2})$/;

function slug(antigen: string): string {
  return antigen
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

export interface WideRegisterTables {
  childrenCsv: string;
  measurementsCsv: string;
  immunizationsCsv: string;
}

const CHILD_HEADERS = [
  "child_alias",
  "child_name_synthetic",
  "date_of_birth",
  "sex",
  "mother_name_synthetic",
  "mother_phone",
  "rt_rw",
  "dasawisma",
  "has_kia_book",
  "birth_weight_kg",
  "posyandu_status",
] as const;

const MEASUREMENT_HEADERS = [
  "child_alias",
  "period",
  "measured_date",
  "weight_kg",
  "height_cm",
  "source",
  "status_marker_from_source",
] as const;

const IMMUNIZATION_HEADERS = [
  "child_alias",
  "antigen",
  "dose_status",
  "date_given",
  "due_date",
  "place",
] as const;

/**
 * Pecah CSV register lebar menjadi tiga CSV tidy. Melempar Error
 * berbahasa Indonesia bila header tidak bisa dikenali sama sekali —
 * pemanggil (service) mengubahnya menjadi 400 untuk bidan.
 */
export function wideRegisterToTidy(text: string): WideRegisterTables {
  const parsed = Papa.parse<Record<string, string>>(text, {
    header: true,
    skipEmptyLines: true,
  });
  const headers = parsed.meta.fields ?? [];
  if (!headers.includes("child_alias")) {
    throw new Error(
      "Kolom child_alias tidak ditemukan. Pakai template register yang disediakan (kolom pertama: child_alias).",
    );
  }
  const months = headers
    .map((h) => MONTH_RE.exec(h.trim()))
    .filter((m): m is RegExpExecArray => m !== null)
    .map((m) => `${m[1]}-${m[2]}`)
    .sort();
  if (months.length === 0) {
    throw new Error(
      "Tidak ada kolom berat bulanan (bb_2026_01 dst). Pakai template register yang disediakan.",
    );
  }
  const antigenColumns = DEFAULT_ANTIGENS.map((label) => ({
    label,
    slug: slug(label),
  })).filter((a) => headers.includes(`${a.slug}_status`));

  const children: Record<string, string>[] = [];
  const measurements: Record<string, string>[] = [];
  const immunizations: Record<string, string>[] = [];

  for (const row of parsed.data) {
    const alias = (row.child_alias ?? "").trim();
    const hasMonthData = months.some(
      (per) => (row[`bb_${per.replace("-", "_")}`] ?? "").trim() !== "",
    );
    if (!alias && !hasMonthData) continue; // baris kosong di spreadsheet
    children.push({
      child_alias: alias,
      child_name_synthetic: row.child_name ?? "",
      date_of_birth: row.date_of_birth ?? "",
      sex: row.sex ?? "",
      mother_name_synthetic: row.mother_name ?? "",
      mother_phone: row.mother_phone ?? "",
      rt_rw: row.rt_rw ?? "",
      dasawisma: row.dasawisma ?? "",
      has_kia_book: row.has_kia_book ?? "",
      birth_weight_kg: row.birth_weight_kg ?? "",
      posyandu_status: "ACTIVE",
    });
    // Baris tanpa alias tidak bisa menautkan timbang/imunisasi ke anak
    // mana pun — verdict-nya cukup di baris anaknya sendiri.
    if (!alias) continue;
    for (const per of months) {
      const key = per.replace("-", "_");
      const weight = (row[`bb_${key}`] ?? "").trim();
      if (!weight) continue;
      const marker = (row[`ket_${key}`] ?? "").toUpperCase();
      measurements.push({
        child_alias: alias,
        period: per,
        // Register hanya mencatat bulan — tanggal diisi pertengahan bulan.
        measured_date: `${per}-15`,
        weight_kg: weight,
        height_cm: (row[`tb_${key}`] ?? "").trim(),
        source: "POSYANDU",
        status_marker_from_source: marker.includes("BGM") ? "BGM" : "",
      });
    }
    for (const a of antigenColumns) {
      const status = (row[`${a.slug}_status`] ?? "").trim().toUpperCase();
      if (!status) continue;
      immunizations.push({
        child_alias: alias,
        antigen: a.label,
        dose_status: status,
        date_given: (row[`${a.slug}_date`] ?? "").trim(),
        due_date: "",
        place: "",
      });
    }
  }

  return {
    childrenCsv: Papa.unparse(children, { columns: [...CHILD_HEADERS] }),
    measurementsCsv: Papa.unparse(measurements, {
      columns: [...MEASUREMENT_HEADERS],
    }),
    immunizationsCsv: Papa.unparse(immunizations, {
      columns: [...IMMUNIZATION_HEADERS],
    }),
  };
}

/** Header template register 1 file (untuk public/template-register.csv). */
export function registerTemplateHeader(year = 2026): string[] {
  const headers = [
    "child_alias",
    "child_name",
    "date_of_birth",
    "sex",
    "mother_name",
    "mother_phone",
    "rt_rw",
    "dasawisma",
    "has_kia_book",
    "birth_weight_kg",
  ];
  for (let m = 1; m <= 12; m++) {
    const mm = String(m).padStart(2, "0");
    headers.push(`bb_${year}_${mm}`, `tb_${year}_${mm}`, `ket_${year}_${mm}`);
  }
  for (const antigen of DEFAULT_ANTIGENS) {
    headers.push(`${slug(antigen)}_status`, `${slug(antigen)}_date`);
  }
  return headers;
}
