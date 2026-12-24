/** Tipe bersama client & server. Tanpa dependensi runtime. */

export type Role = "BIDAN" | "KADER";

export interface PublicUser {
  id: string;
  posyandu_id: string;
  role: Role;
  display_name: string;
  username: string;
  email: string | null;
  /** Sesi demo (data sintetis) vs akun asli production. */
  is_demo: boolean;
  /** Akun hasil seed production wajib mengganti sandi awal sebelum bisa beraktivitas. */
  must_change_password: boolean;
  /** Nama posyandu pemilik akun — UI tidak boleh meng-hardcode nama posyandu. */
  posyandu_name: string;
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
  /** Tinggi/panjang badan (cm) bila sumber mencatatnya; null = tidak diukur. */
  height_cm?: number | null;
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

/**
 * Kode masalah kualitas data register (UNIDA-533). Ini penilaian kelengkapan
 * dan konsistensi catatan, bukan diagnosis maupun penilaian akurasi klinis.
 */
export const DATA_QUALITY_ISSUE_CODES = [
  "KEY_FIELD_MISSING",
  "INVALID_DATE_OF_BIRTH",
  "DUPLICATE_CHILD_ALIAS",
  "NO_MEASUREMENT",
  "INVALID_MEASUREMENT_DATE",
  "INVALID_MEASUREMENT_PERIOD",
  "DATE_PERIOD_MISMATCH",
  "MEASUREMENT_AFTER_PERIOD",
  "MEASUREMENT_BEFORE_BIRTH",
  "INVALID_WEIGHT",
  "INVALID_HEIGHT",
  "IMPLAUSIBLE_WEIGHT_CHANGE",
  "STALE_LATEST_MEASUREMENT",
  "DUPLICATE_MEASUREMENT_PERIOD",
  "CONFLICTING_MEASUREMENT",
  "IMMUNIZATION_MISSING_DATE",
  "INVALID_IMMUNIZATION_STATUS",
  "EMPTY_IMMUNIZATION_ANTIGEN",
  "DUPLICATE_IMMUNIZATION",
  "CONFLICTING_IMMUNIZATION",
] as const;

export type DataQualityIssueCode = (typeof DATA_QUALITY_ISSUE_CODES)[number];

/** Satu balita yang datanya perlu diverifikasi bidan sebelum diputuskan kunjungan. */
export interface DataVerificationItem {
  child_id: string;
  child_alias: string;
  rt_rw: string;
  issue_codes: DataQualityIssueCode[];
  /** Alasan data yang kurang atau bertentangan, bahasa Indonesia untuk bidan. */
  reasons: string[];
}

/** Ringkasan dua jalur hasil pindaian. */
export interface ScanTriageSummary {
  needs_visit: number;
  needs_verification: number;
}

/** Kontrak bersama server dan UI untuk pembagian dua jalur hasil scan. */
export interface ScanTriage extends ScanTriageSummary {
  period: string;
  needs_visit_flags: ScanFlag[];
  needs_verification_items: DataVerificationItem[];
}

/**
 * Status antrean sadar kapasitas (UNIDA-532). Hanya antrean aktif yang boleh
 * menjadi tugas menunggu persetujuan bidan. Waitlist tidak pernah menjadi
 * tugas aktif sampai kapasitas dibuka atau bidan menyetujui.
 */
export const CAPACITY_QUEUE_ITEM_STATUSES = [
  "ACTIVE_PENDING_MIDWIFE_APPROVAL",
  "WAITLISTED_NO_TASK",
] as const;

export type CapacityQueueItemStatus =
  (typeof CAPACITY_QUEUE_ITEM_STATUSES)[number];

export interface CapacityQueueItem {
  /** Posisi 1..N di antrean aktif atau 1..M di daftar tunggu, mengikuti skor kanonis. */
  queue_position: number;
  child_alias: string;
  rt_rw: string;
  /** Kader wilayah yang memegang slot; null bila data penugasan kader belum tersedia. */
  kader_user_id: string | null;
  kader_label: string | null;
  priority_score: number;
  codes: string[];
  /** Alasan kunjungan sekaligus alasan urutan dan kapasitas untuk bidan, tanpa PII. */
  reason: string;
  status: CapacityQueueItemStatus;
}

export interface CapacityRtGroup {
  rt_rw: string;
  kader_user_id: string | null;
  kader_label: string | null;
  /** Total slot pada RT ini (kapasitas kader wilayah, atau asumsi satu kader per RT). */
  capacity: number;
  active_count: number;
  waitlist_count: number;
  active_aliases: string[];
  waitlist_aliases: string[];
}

export interface CapacityQueueSummary {
  /** Bawaan 6 kunjungan per kader per minggu, diatur di scan_config bidan. */
  capacity_per_kader: number;
  total_capacity: number;
  /** Jumlah flag jalur perlu kunjungan yang sah jadi tugas (tanpa BGM saja). */
  eligible: number;
  active_count: number;
  waitlist_count: number;
  kader_count: number;
  rt_count: number;
  /** Asumsi eksplisit bila data kader tidak lengkap, null bila lengkap. */
  assumption: string | null;
  /** Ringkasan kapasitas bahasa Indonesia; menegaskan waitlist tanpa tugas aktif. */
  notes: string[];
}

/** Kontrak bersama server dan UI untuk antrean kunjungan sadar kapasitas per RT. */
export interface CapacityQueue {
  period: string;
  active_queue: CapacityQueueItem[];
  waitlist: CapacityQueueItem[];
  groups_per_rt: CapacityRtGroup[];
  summary: CapacityQueueSummary;
}

/**
 * Label jujur wajib pada ringkasan efisiensi (UNIDA-534): membedakan
 * perbandingan skenario simulasi dari dampak lapangan yang terukur.
 */
export const EFFICIENCY_SIMULATION_LABEL =
  "Estimasi simulasi dari data sintetis, bukan dampak terukur di lapangan";

/**
 * Kontrak bersama server dan UI untuk ringkasan efisiensi transparan
 * (UNIDA-534). Seluruh angka dihitung server dari capacity_queue dan register
 * yang ada; UI hanya menampilkan, tanpa menghitung ulang atau menambah klaim.
 */
export interface EfficiencySummary {
  period: string;
  /** Label simulasi bahasa Indonesia yang menyertai setiap tampilan angka. */
  simulation_label: string;
  /** Asumsi menit per kunjungan kader yang dipakai estimasi jam. */
  minutes_per_visit: number;
  /** Definisi tepat populasi kunjungan menyeluruh dari data register yang ada. */
  blanket_definition: string;
  /** Jumlah kunjungan terarah dari antrean aktif capacity_queue. */
  targeted_visits: number;
  /** Jumlah kunjungan menyeluruh ke semua anak terdaftar pada periode. */
  blanket_visits: number;
  /** blanket_visits dikurangi targeted_visits. */
  visits_saved: number;
  /** Persentase penghematan kunjungan 0-100, ditetapkan 0 bila blanket_visits 0. */
  savings_percent: number;
  /** targeted_visits dikali minutes_per_visit dibagi 60. */
  targeted_hours: number;
  /** blanket_visits dikali minutes_per_visit dibagi 60. */
  blanket_hours: number;
  /** visits_saved dikali minutes_per_visit dibagi 60. */
  hours_saved: number;
  /** Seluruh asumsi dan batas simulasi bahasa Indonesia untuk bidan. */
  assumptions: string[];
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

/**
 * Label bahasa manusia untuk kode balasan WA ibu (messages.reply_code) —
 * sumber tunggal untuk UI bidan & kader. Kunci adalah kode yang benar-benar
 * disimpan (lihat domain/parentReply.ts: "1"/"2"/"DANGER"/…); alias nama
 * intent (VISIT_OK, DANGER_SIGN, dst.) dipertahankan untuk data lama.
 * Balasan bebas (UNKNOWN) tidak punya kunci: teks aslinya kini tampil dari
 * messages.reply_body, bukan dari kode ini.
 */
export const PARENT_REPLY_LABELS: Record<string, string> = {
  "1": "Ibu setuju dikunjungi kader",
  "2": "Ibu akan datang ke posyandu/pustu",
  VISIT_OK: "Ibu setuju dikunjungi kader",
  POSYANDU_OK: "Ibu akan datang ke posyandu/pustu",
  RESCHEDULE: "Ibu minta jadwal ulang",
  DANGER: "Tanda bahaya dari ibu — perlu perhatian bidan",
  DANGER_SIGN: "Tanda bahaya dari ibu — perlu perhatian bidan",
  TANYA_JADWAL: "Ibu bertanya jadwal posyandu",
  TANYA_IMUNISASI: "Ibu bertanya status imunisasi anak",
  TANYA_BERAT: "Ibu bertanya hasil timbang anak",
  TANYA_STATUS: "Ibu bertanya status/pertumbuhan anak",
  CHECK_STATUS: "Ibu bertanya status/pertumbuhan anak",
  LIMIT: "Ibu mencapai batas tanya bot",
  IDENTITY_AMBIGUOUS: "Identitas pengirim ambigu — data tidak ditampilkan",
  SAPAAN: "Ibu menyapa bot",
  MENU: "Ibu membuka menu bantuan bot",
  PILIH_ANAK: "Ibu sedang memilih balita",
  REGISTER_CONFIRMED: "Ibu mengirim data diri via WA",
  REGISTER_RETRY: "Ibu diminta melengkapi data pendaftaran",
  VOICE_FALLBACK: "Catatan suara ibu tidak terbaca — diminta mengetik",
  SELECT_CHILD: "Ibu diminta memilih balita",
};

/**
 * Alasan ibu tidak datang pada hari buka — dicatat kader saat kunjungan
 * berhasil ditemui. Kategorinya sengaja operasional (bukan klinis) agar
 * bidan bisa mengagregatkannya dan memperbaiki layanan (jam buka, antrean,
 * pengingat), bukan menyalahkan ibu.
 */
export const ABSENCE_REASON_CODES = [
  "WORK",
  "DISTANCE_NO_ESCORT",
  "CHILD_SICK_OR_SLEEP",
  "FORGOT_SCHEDULE",
  "THOUGHT_COMPLETE",
  "SERVICE_EXPERIENCE",
  "OTHER",
] as const;

export type AbsenceReasonCode = (typeof ABSENCE_REASON_CODES)[number];

export const ABSENCE_REASON_LABELS: Record<AbsenceReasonCode, string> = {
  WORK: "Jam kerja bentrok",
  DISTANCE_NO_ESCORT: "Jarak jauh / tidak ada yang mengantar",
  CHILD_SICK_OR_SLEEP: "Anak sakit atau tidur",
  FORGOT_SCHEDULE: "Lupa jadwal",
  THOUGHT_COMPLETE: "Mengira imunisasi sudah lengkap",
  SERVICE_EXPERIENCE: "Pengalaman antrean/jadwal layanan",
  OTHER: "Alasan lain",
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

/**
 * Draf pengingat yang disiapkan agen dan ditinjau bidan (UNIDA-530).
 * Semua nilai label sudah bahasa Indonesia siap tampil; tidak ada kode
 * teknis mentah atau status pengiriman yang mengklaim pesan terkirim.
 */
export interface ReminderDraftView {
  task_id: string;
  child_alias: string;
  draf: string;
  alasan_tindak_lanjut: string;
  status: string;
  sumber: string;
  prioritas: number;
  diedit_oleh: string | null;
  diedit_pada: string | null;
  alasan_penolakan: string | null;
  pengiriman: string;
}

export interface ReminderDraftActionResponse {
  ok: boolean;
  draf: ReminderDraftView;
}

export interface ReminderDraftApproveResponse {
  ok: boolean;
  draf: ReminderDraftView;
  delivered: number;
  queued: number;
  /** "simulated" atau "baileys". */
  provider: string;
  /** Label jujur, mis. "Tercatat di outbox simulasi, belum terkirim ke WhatsApp". */
  pengiriman_label: string;
}
