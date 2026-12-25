import type { ResolvedScanConfig } from "@server/modules/settings/domain/bidanSettings";
import type {
  ChildInput,
  ImmunizationInput,
  MeasurementInput,
} from "@shared/types";

/**
 * Tool registry agen (domain murni, tanpa DB/LLM) adalah satu-satunya jalur
 * yang boleh dipanggil model bahasa. Tool pembaca deterministik: angka yang
 * dilihat model adalah output fungsi ini, bukan karangan model. Satu tool aksi
 * Dua tool aksi (propose_home_visit_queue, draft_reminder_message) hanya
 * mengusulkan antrean / draf menunggu persetujuan bidan tanpa efek samping
 * kirim. Antrean kunjungan dibatasi kapasitas kader di server: yang muat
 * masuk antrean aktif, sisanya masuk daftar tunggu terprioritas tanpa tugas
 * aktif. Nama anak tidak pernah keluar dari sini: model hanya menerima
 * `child_alias` (kode register) sebagai referensi.
 */
export interface AgentChild extends ChildInput {
  has_kia_book?: number | boolean;
  child_name?: string | null;
}

export interface KaderAssignmentInput {
  kader_user_id: string;
  kader_label?: string | null;
  rt_rw: string;
  dasawisma?: string | null;
}

export interface AgentToolDataset {
  children: AgentChild[];
  measurements: MeasurementInput[];
  immunizations: ImmunizationInput[];
  kaderAssignments?: KaderAssignmentInput[];
  /** Aturan pindaian bidan (bobot + ambang) — dipakai scan kanonis agar run berikutnya mengikuti pengaturan terbaru. */
  scanConfig?: ResolvedScanConfig;
}

export const AGENT_TOOL_NAMES = [
  "get_register_overview",
  "compute_skdn",
  "scan_missing_services",
  "get_child_history",
  "get_coverage_by_rt",
  "get_kader_workload",
  "draft_household_brief",
  "propose_home_visit_queue",
  "draft_reminder_message",
] as const;

const fn = (
  name: string,
  description: string,
  properties: Record<string, unknown>,
  required: string[] = [],
) => ({
  type: "function",
  function: {
    name,
    description,
    parameters: {
      type: "object",
      properties,
      additionalProperties: false,
      required,
    },
  },
});
const periodProp = (description: string) =>
  ({
    type: "string",
    description,
    pattern: "^\\d{4}-(0[1-9]|1[0-2])$",
  }) as Record<string, unknown>;

/** Skema tool OpenAI-compatible untuk loop orkestrasi LLM. */
export const AGENT_TOOLS = [
  fn(
    "get_register_overview",
    "Orientasi awal: jumlah balita aktif, catatan timbang/imunisasi, periode tersedia, dan sebaran per RT. Panggil pertama sebelum tool lain.",
    {
      period: periodProp("Periode pindaian yyyy-mm"),
    },
    ["period"],
  ),
  fn(
    "compute_skdn",
    "Hitung SKDN (S/K/D/N) dan rasionya untuk periode dari data register.",
    {
      period: periodProp("Periode yyyy-mm"),
    },
    ["period"],
  ),
  fn(
    "scan_missing_services",
    "Pindai layanan terlewat per balita dan pisahkan dua jalur: perlu kunjungan (belum ditimbang, absen beruntun, berat tidak naik, imunisasi terlewat, penanda BGM dari sumber, dengan skor dan alasan) serta perlu verifikasi data (register kosong, basi, tidak bisa dibaca, atau bertentangan, dengan alasan data). Anak pada jalur verifikasi data belum boleh diusulkan untuk kunjungan atau pengingat.",
    {
      period: periodProp("Periode yyyy-mm"),
      min_priority: {
        type: "number",
        description: "Saring skor prioritas minimum 0-100 (default 0 = semua)",
      },
      limit: {
        type: "integer",
        description: "Maksimum anak yang dikembalikan, 1-50 (default 30)",
      },
    },
    ["period"],
  ),
  fn(
    "get_child_history",
    "Telusuri satu balita berdasarkan child_alias dari hasil scan: riwayat timbang, imunisasi terlewat/terjadwal, dan alasan masuk daftar untuk periode ini. Pakai untuk memeriksa anak prioritas tertinggi sebelum menyimpulkan.",
    {
      child_alias: {
        type: "string",
        description:
          "Kode register anak, mis. BAL-004 (persis dari output scan)",
      },
      period: periodProp("Periode yyyy-mm"),
    },
    ["child_alias", "period"],
  ),
  fn(
    "get_coverage_by_rt",
    "Cakupan per RT: jumlah balita, anak terflag, skor tertinggi, imunisasi terlewat, dan kader wilayahnya. Pakai untuk melihat beban per wilayah.",
    {
      period: periodProp("Periode yyyy-mm"),
    },
    ["period"],
  ),
  fn(
    "get_kader_workload",
    "Daftar kader dan wilayah RT penugasannya. Pakai untuk menilai distribusi tugas sebelum antrean disetujui bidan.",
    {},
  ),
  fn(
    "draft_household_brief",
    "Susun brief kunjungan rumah tangga SAJI untuk satu anak: alasan kunjungan, riwayat timbang terakhir, imunisasi tertinggal, checklist konseling. Teks dibuat dari data terstruktur tanpa kesimpulan diagnosis.",
    {
      child_alias: {
        type: "string",
        description: "Kode register anak (persis dari output scan)",
      },
      period: periodProp("Periode yyyy-mm"),
    },
    ["child_alias", "period"],
  ),
  fn(
    "propose_home_visit_queue",
    "Usulkan antrean kunjungan rumah untuk satu periode dari daftar child_alias pada jalur perlu kunjungan hasil scan_missing_services, dengan alasan singkat opsional per anak. Server memvalidasi alias terhadap flag kanonis periode, menolak alias tak dikenal, perlu verifikasi data, BGM saja, tidak terflag, atau duplikat, lalu memakai skor, alasan, dan urutan kanonis server. Kapasitas kader dihitung server dari pengaturan bidan dan penugasan per RT: anak yang muat masuk antrean aktif menunggu persetujuan bidan, sisanya masuk daftar tunggu terprioritas tanpa tugas aktif sampai kapasitas dibuka atau bidan menyetujui.",
    {
      period: periodProp(
        "Periode pindaian yyyy-mm (dikunci ke periode run oleh server)",
      ),
      items: {
        type: "array",
        description:
          "Daftar usulan maksimal 50 anak, gunakan child_alias persis dari jalur perlu kunjungan pada output scan_missing_services",
        items: {
          type: "object",
          properties: {
            child_alias: {
              type: "string",
              description: "Kode register anak (persis dari output scan)",
            },
            reason: {
              type: "string",
              description:
                "Alasan singkat opsional; server menggantinya dengan alasan kanonis",
            },
          },
          additionalProperties: false,
          required: ["child_alias"],
        },
      },
    },
    ["period", "items"],
  ),
  fn(
    "draft_reminder_message",
    "Susun draf pesan pengingat WA ke ibu untuk satu balita pada jalur perlu kunjungan di periode run, dengan jenis alasan tindak lanjut opsional. Server menyusun teks dari data terstruktur kanonis (tanpa nama anak/ibu, NIK, nomor telepon, diagnosis, atau janji layanan) dan menolak alias karangan, perlu verifikasi data, tidak terflag, BGM saja, atau jenis alasan yang tidak cocok. Hasil berstatus draf menunggu persetujuan bidan, tanpa efek samping kirim.",
    {
      period: periodProp(
        "Periode pindaian yyyy-mm (dikunci ke periode run oleh server)",
      ),
      child_alias: {
        type: "string",
        description:
          "Kode register anak, persis dari jalur perlu kunjungan pada output scan_missing_services",
      },
      follow_up_reason: {
        type: "string",
        enum: [
          "TINDAK_LANJUT_UMUM",
          "TIDAK_DITIMBANG",
          "BERAT_TIDAK_NAIK",
          "IMUNISASI",
        ],
        description:
          "Jenis alasan tindak lanjut opsional; default pengingat layanan umum. Harus cocok dengan flag kanonis anak.",
      },
    },
    ["child_alias", "period"],
  ),
];
