export type ImportCsvKind = "children" | "measurements" | "immunizations";

const CHILD_ALIAS_ALIASES = [
  "child_alias",
  "alias",
  "alias_anak",
  "kode_anak",
  "id_anak",
  "nomor_urut",
  "no_urut",
];

const HEADER_ALIASES: Record<ImportCsvKind, Record<string, string[]>> = {
  children: {
    child_alias: CHILD_ALIAS_ALIASES,
    child_name: [
      "child_name",
      "child_name_synthetic",
      "nama_anak",
      "nama_bayi",
      "nama_bayi_balita",
      "nama",
    ],
    date_of_birth: [
      "date_of_birth",
      "tanggal_lahir",
      "tgl_lahir",
      "tanggal_lahir_anak",
      "tgl_lahir_anak",
      "lahir",
    ],
    sex: ["sex", "jenis_kelamin", "jk", "kelamin", "gender"],
    mother_name: [
      "mother_name",
      "mother_name_synthetic",
      "nama_ibu",
      "nama_ibu_kandung",
      "ibu",
    ],
    mother_phone: [
      "mother_phone",
      "mother_phone_synthetic",
      "phone",
      "no_hp_ibu",
      "nomor_hp_ibu",
      "nomor_telepon_ibu",
      "telepon_ibu",
      "no_wa_ibu",
      "whatsapp_ibu",
    ],
    rt_rw: ["rt_rw", "rt_r_w", "dusunt_rt", "rt", "alamat"],
    dasawisma: ["dasawisma", "kelompok_dasawisma"],
    has_kia_book: [
      "has_kia_book",
      "punya_kia",
      "punya_buku_kia",
      "buku_kia",
      "memiliki_kia",
      "kia",
    ],
    birth_weight_kg: [
      "birth_weight_kg",
      "bb_lahir",
      "berat_lahir",
      "berat_badan_lahir",
      "bbl",
    ],
    posyandu_status: ["posyandu_status", "status", "status_posyandu"],
  },
  measurements: {
    child_alias: CHILD_ALIAS_ALIASES,
    period: ["period", "periode", "bulan", "periode_timbang", "bulan_timbang"],
    measured_date: [
      "measured_date",
      "tanggal",
      "tanggal_timbang",
      "tgl_timbang",
      "tanggal_pengukuran",
      "tgl_pengukuran",
      "tanggal_ukur",
    ],
    weight_kg: [
      "weight_kg",
      "bb",
      "berat",
      "berat_kg",
      "berat_badan",
      "berat_badan_kg",
    ],
    height_cm: [
      "height_cm",
      "tb",
      "tinggi",
      "tinggi_cm",
      "tinggi_badan",
      "panjang_badan",
      "pb",
    ],
    source: ["source", "sumber"],
    status_marker_from_source: [
      "status_marker_from_source",
      "status_gizi",
      "status",
      "ket",
      "keterangan",
      "penanda",
      "bgm",
    ],
  },
  immunizations: {
    child_alias: CHILD_ALIAS_ALIASES,
    antigen: ["antigen", "vaksin", "imunisasi", "jenis_vaksin", "nama_vaksin"],
    dose_status: ["dose_status", "status", "status_imunisasi", "pemberian"],
    date_given: [
      "date_given",
      "tanggal_diberikan",
      "tgl_diberikan",
      "tanggal_pemberian",
      "diberikan",
    ],
    due_date: [
      "due_date",
      "jatuh_tempo",
      "tanggal_jatuh_tempo",
      "jadwal",
      "jadwal_imunisasi",
    ],
    place: ["place", "tempat", "lokasi", "tempat_imunisasi", "pos_imunisasi"],
  },
};

export function aliasLookup(kind: ImportCsvKind): Map<string, string> {
  const map = new Map<string, string>();
  for (const [canonical, aliases] of Object.entries(HEADER_ALIASES[kind])) {
    map.set(canonical, canonical);
    for (const a of aliases) map.set(a, canonical);
  }
  return map;
}

/** "Nama Anak (BAL)" → "nama_anak_bal"; BOM dibuang. */
export function normalizeHeaderName(header: string): string {
  return header
    .replace(/^\uFEFF/, "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}
