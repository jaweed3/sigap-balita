export const REGISTER_FIELD_LABELS: Record<string, string> = {
  mother_name: "Nama ibu",
  child_name: "Nama anak",
  date_of_birth: "Tanggal lahir",
  sex: "Jenis kelamin",
  rt_rw: "RT/RW",
};

/** Nilai field register untuk ditampilkan (sex disimpan L/P, tampil dibaca manusia). */
export function registerFieldDisplay(key: string, value: unknown): string {
  if (key === "sex") return value === "P" ? "Perempuan" : "Laki-laki";
  return String(value);
}
