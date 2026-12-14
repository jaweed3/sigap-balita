import { IMMUNIZATION_STATUS_LABEL } from "../../../lib/format";

export const FILE_TABS = [
  { file: "children.csv", label: "Anak" },
  { file: "measurements.csv", label: "Penimbangan" },
  { file: "immunizations.csv", label: "Imunisasi" },
] as const;

export type FileTab = (typeof FILE_TABS)[number]["file"];
export const PER_PAGE = 25;

export const FIELD_LABELS: Record<string, string> = {
  child_alias: "Alias anak",
  child_name: "Nama anak",
  child_name_synthetic: "Nama anak",
  date_of_birth: "Tanggal lahir",
  sex: "Jenis kelamin (L/P)",
  mother_name: "Nama ibu",
  mother_name_synthetic: "Nama ibu",
  mother_phone: "Nomor WA ibu",
  rt_rw: "RT/RW",
  dasawisma: "Dasawisma",
  has_kia_book: "Punya Buku KIA (YA/TIDAK)",
  birth_weight_kg: "Berat lahir (kg)",
  period: "Periode (YYYY-MM)",
  measured_date: "Tanggal timbang",
  weight_kg: "Berat (kg)",
  height_cm: "Tinggi (cm)",
  source: "Sumber",
  status_marker_from_source: "Penanda (BGM/NORMAL)",
  antigen: "Vaksin",
  dose_status: "Status (GIVEN/DUE/MISSED)",
  date_given: "Tanggal diberikan",
  due_date: "Jatuh tempo",
  place: "Tempat",
  posyandu_status: "Status posyandu",
};

/** Sel tabel per file dari payload CSV asli (kolom mengikuti format sample-data). */
export function rowCells(
  file: FileTab,
  p: Record<string, string>,
): { headers: string[]; cells: string[] } {
  if (file === "children.csv") {
    return {
      headers: ["Alias", "Nama anak", "Tgl lahir", "JK", "RT/RW", "Ibu"],
      cells: [
        p.child_alias ?? "—",
        p.child_name_synthetic || p.child_name || "—",
        p.date_of_birth ?? "—",
        p.sex ?? "—",
        p.rt_rw || p.dusunt_rt || "—",
        p.mother_name_synthetic || p.mother_name || "—",
      ],
    };
  }
  if (file === "measurements.csv") {
    return {
      headers: ["Alias", "Periode", "Tanggal", "Berat", "Tinggi"],
      cells: [
        p.child_alias ?? "—",
        p.period || (p.measured_date ?? "").slice(0, 7) || "—",
        p.measured_date ?? "—",
        p.weight_kg ? `${p.weight_kg} kg` : "—",
        p.height_cm ? `${p.height_cm} cm` : "—",
      ],
    };
  }
  return {
    headers: ["Alias", "Vaksin", "Status", "Diberikan", "Jatuh tempo"],
    cells: [
      p.child_alias ?? "—",
      p.antigen ?? "—",
      IMMUNIZATION_STATUS_LABEL[p.dose_status ?? ""] ?? p.dose_status ?? "—",
      p.date_given || "—",
      p.due_date || "—",
    ],
  };
}
