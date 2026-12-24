/**
 * Klasifikasi balasan ibu via WhatsApp (domain murni, deterministik).
 *
 * Ibu tidak memakai aplikasi/web — cukup balas pesan pengingat:
 *  - "1"              → setuju dikunjungi kader di rumah
 *  - "2"              → akan datang ke posyandu/pustu sendiri
 *  - kata kunci jadwal → minta jadwal ulang
 *  - kata kunci tanda bahaya → ESKALASI ke bidan (jalur cepat, bukan antrean)
 *  - pertanyaan data terjadwal (jadwal/imunisasi/berat/status) → dijawab
 *    faktual dari catatan posyandu; pertanyaan "normal?" masuk CHECK_STATUS
 *    yang hanya memberi ringkasan catatan + arahan verifikasi ke bidan.
 * Selain itu tidak ditebak: disimpan sebagai balasan bebas untuk bidan/kader.
 * Klasifikasi ini tidak memberi nasihat klinis apa pun.
 */
import { normalizePhone } from "@server/modules/children/domain/phone";

export type ParentReplyIntent =
  | "VISIT_OK"
  | "POSYANDU_OK"
  | "RESCHEDULE"
  | "DANGER_SIGN"
  | "CHECK_SCHEDULE"
  | "CHECK_IMMUNIZATION"
  | "CHECK_WEIGHT"
  | "CHECK_STATUS"
  | "GREETING"
  | "HELP"
  | "UNKNOWN";

export interface ParentReplyClassification {
  intent: ParentReplyIntent;
  /** Kode singkat yang disimpan di messages.reply_code dan ditampilkan di dashboard bidan. */
  replyCode: string;
}

/** Intent tanya-data yang boleh dijawab bot dari catatan (di luar ini tidak ada tanya-jawab bebas). */
export const PARENT_PULL_INTENTS = [
  "CHECK_SCHEDULE",
  "CHECK_IMMUNIZATION",
  "CHECK_WEIGHT",
  "CHECK_STATUS",
] as const;
export type ParentPullIntent = (typeof PARENT_PULL_INTENTS)[number];
/** Maksimum pertanyaan data yang dijawab bot per nomor per jendela rolling. */
export const PARENT_PULL_LIMIT = 3;
export const PARENT_PULL_WINDOW_MS = 24 * 60 * 60 * 1000;

export function isParentPullIntent(intent: string): intent is ParentPullIntent {
  return (PARENT_PULL_INTENTS as readonly string[]).includes(intent);
}

/** Awal jendela rolling limit (ISO) untuk timestamp `now`. */
export function pullWindowSince(now: Date | number | string): string {
  const t = now instanceof Date ? now.getTime() : new Date(now).getTime();
  return new Date(t - PARENT_PULL_WINDOW_MS).toISOString();
}

/** Kandidat balita minimal untuk resolusi identitas pengirim (service memetakan record DB ke bentuk ini). */
export interface ParentChildCandidate {
  id: string;
  posyandu_id: string;
  child_alias: string;
  child_name?: string | null;
  mother_name?: string | null;
  mother_phone?: string | null;
  status?: string | null;
}

/** Nama anak untuk sapaan ibu: nama operasional record, bukan alias internal BAL-xxx. */
export function parentChildDisplayName(
  c: Pick<ParentChildCandidate, "child_name" | "child_alias">,
): string {
  return c.child_name?.trim() || c.child_alias;
}

function motherNameKey(name?: string | null): string {
  return (name ?? "").trim().toLowerCase().replace(/\s+/g, " ");
}

function isActiveCandidate(c: ParentChildCandidate): boolean {
  return !c.status || c.status.trim().toUpperCase() === "ACTIVE";
}

/**
 * Resolusi balita milik pengirim — fail-closed:
 * - hanya record ACTIVE dengan nomor terdaftar pengirim (query pemanggil),
 * - dibatasi ke satu posyandu (input eksplisit atau sesi percakapan),
 * - ambigu bila satu nomor terikat ke >1 nama ibu, atau >1 posyandu tanpa scope.
 * Pemanggil wajib menolak menampilkan data apa pun saat `ambiguous`.
 */
export function resolvePhoneCandidates(input: {
  posyanduId?: string | null;
  conversationPosyanduId?: string | null;
  byPhone: readonly ParentChildCandidate[];
}): {
  candidates: ParentChildCandidate[];
  posyanduId: string | null;
  ambiguous: boolean;
} {
  const scope = input.posyanduId ?? input.conversationPosyanduId ?? null;
  const candidates = input.byPhone.filter(
    (c) => isActiveCandidate(c) && (!scope || c.posyandu_id === scope),
  );
  const posyanduIds = [...new Set(candidates.map((c) => c.posyandu_id))];
  const motherKeys = new Set(
    candidates.map((c) => motherNameKey(c.mother_name)).filter(Boolean),
  );
  const ambiguous =
    candidates.length > 0 &&
    (motherKeys.size > 1 || (!scope && posyanduIds.length > 1));
  return {
    candidates,
    posyanduId: scope ?? (posyanduIds.length === 1 ? posyanduIds[0] : null),
    ambiguous,
  };
}

/**
 * Tugas hanya boleh mengikat balita bila nomor pengirim cocok dengan
 * nomor ibu terdaftar pada record balita itu. Tanpa nomor (jalur demo
 * internal terpercaya) binding lama dipertahankan; dengan nomor yang
 * tidak cocok binding ditolak agar data anak ibu lain tidak bocor.
 */
export function taskChildBelongsToPhone(
  taskChild: Pick<ParentChildCandidate, "mother_phone"> | null | undefined,
  phone: string | null,
): boolean {
  if (!taskChild) return false;
  if (!phone) return true;
  const childPhone = normalizePhone(taskChild.mother_phone);
  const senderPhone = normalizePhone(phone);
  return Boolean(childPhone && senderPhone && childPhone === senderPhone);
}

const DANGER_KEYWORDS = [
  "sesak",
  "napas cepat",
  "tidak bisa napas",
  "kejang",
  "demam tinggi",
  "panas tinggi",
  "tidak mau makan",
  "tidak mau minum",
  "muntah terus",
  "diare terus",
  "lemas",
  "biru",
  "tidak sadar",
  "pingsan",
  "berdarah",
  "bengkak",
  "tidak buang air",
];

const RESCHEDULE_KEYWORDS = [
  "jadwal ulang",
  "reschedule",
  "besok",
  "minggu depan",
  "bulan depan",
  "tidak bisa",
  "nggak bisa",
  "halangan",
  "sedang kerja",
  "lagi kerja",
  "di luar kota",
  "pulang kampung",
  "anak tidur",
  "anak rewel",
];

// Pertanyaan terjadwal yang dijawab bot dari data posyandu (bukan tebakan).
// Diperiksa SEBELUM reschedule: "posyandu besok jam berapa" adalah pertanyaan
// jadwal, bukan minta jadwal ulang. Tanda bahaya tetap paling pertama.
const SCHEDULE_KEYWORDS = [
  "jadwal posyandu",
  "kapan posyandu",
  "posyandu kapan",
  "jam berapa posyandu",
  "posyandu buka",
  "tanggal posyandu",
  "kapan timbang",
  "jadwal timbang",
  "posyandu besok",
  "jam berapa",
];
const IMMUNIZATION_KEYWORDS = [
  "imunisasi",
  "vaksin",
  "suntik",
  "vaksinasinya",
  "imunisasinya",
];
const WEIGHT_KEYWORDS = [
  "berat anak",
  "beratnya",
  "timbang berapa",
  "hasil timbang",
  "pertumbuhan",
  "naik berapa",
  "bb anak",
];
// Diperiksa SEBELUM berat: "berat anak saya normal nggak?" butuh ringkasan
// status (bukan sekadar angka), dan jawabannya tidak pernah menilai
// normal/tidak — lihat CHECK_STATUS di parentBot.ts. "status imunisasi"
// tetap CHECK_IMMUNIZATION karena pemeriksa imunisasi berjalan lebih dulu.
const STATUS_KEYWORDS = [
  "status anak",
  "statusnya",
  "apakah normal",
  "normal nggak",
  "normal ga",
  "normal tidak",
  "normal atau tidak",
  "normal kan",
  "normal?",
  "bagaimana pertumbuhan",
  "pertumbuhan anak",
  "status pertumbuhan",
  "laporan anak",
  "ringkasan anak",
  "cek status",
  "kondisi anak saya",
  "normal",
];
const GREETING_PREFIXES = [
  "halo",
  "hallo",
  "hello",
  "assalamu",
  "selamat pagi",
  "selamat siang",
  "selamat sore",
  "selamat malam",
];
const HELP_KEYWORDS = ["bantuan", "bisa apa", "tanya apa", "apa saja", "menu"];

export function classifyParentReply(body: string): ParentReplyClassification {
  const text = body.trim().toLowerCase();
  if (text === "1") return { intent: "VISIT_OK", replyCode: "1" };
  if (text === "2") return { intent: "POSYANDU_OK", replyCode: "2" };
  if (DANGER_KEYWORDS.some((k) => text.includes(k))) {
    return { intent: "DANGER_SIGN", replyCode: "DANGER" };
  }
  if (SCHEDULE_KEYWORDS.some((k) => text.includes(k))) {
    return { intent: "CHECK_SCHEDULE", replyCode: "TANYA_JADWAL" };
  }
  if (IMMUNIZATION_KEYWORDS.some((k) => text.includes(k))) {
    return { intent: "CHECK_IMMUNIZATION", replyCode: "TANYA_IMUNISASI" };
  }
  if (STATUS_KEYWORDS.some((k) => text.includes(k))) {
    return { intent: "CHECK_STATUS", replyCode: "TANYA_STATUS" };
  }
  if (WEIGHT_KEYWORDS.some((k) => text.includes(k))) {
    return { intent: "CHECK_WEIGHT", replyCode: "TANYA_BERAT" };
  }
  if (RESCHEDULE_KEYWORDS.some((k) => text.includes(k))) {
    return { intent: "RESCHEDULE", replyCode: "RESCHEDULE" };
  }
  if (HELP_KEYWORDS.some((k) => text.includes(k))) {
    return { intent: "HELP", replyCode: "MENU" };
  }
  if (GREETING_PREFIXES.some((k) => text.startsWith(k))) {
    return { intent: "GREETING", replyCode: "SAPAAN" };
  }
  return { intent: "UNKNOWN", replyCode: body.trim().slice(0, 120) || "?" };
}

/** Label bahasa polos kode balasan ibu untuk dashboard bidan/kader. */
export const PARENT_REPLY_LABEL: Record<string, string> = {
  "1": "Ibu setuju dikunjungi kader",
  "2": "Ibu akan datang ke posyandu/pustu",
  RESCHEDULE: "Ibu minta jadwal ulang",
  DANGER: "Tanda bahaya dari ibu — eskalasi ke bidan",
  TANYA_JADWAL: "Ibu bertanya jadwal posyandu",
  TANYA_IMUNISASI: "Ibu bertanya status imunisasi anak",
  TANYA_BERAT: "Ibu bertanya hasil timbang anak",
  TANYA_STATUS: "Ibu bertanya status/pertumbuhan anak",
  LIMIT: "Ibu mencapai batas tanya bot",
  IDENTITY_AMBIGUOUS: "Identitas pengirim ambigu — data tidak ditampilkan",
  SAPAAN: "Ibu menyapa bot",
  MENU: "Ibu membuka menu bantuan bot",
};
