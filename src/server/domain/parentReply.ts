/**
 * Klasifikasi balasan ibu via WhatsApp (domain murni, deterministik).
 *
 * Ibu tidak memakai aplikasi/web — cukup balas pesan pengingat:
 *  - "1"              → setuju dikunjungi kader di rumah
 *  - "2"              → akan datang ke posyandu/pustu sendiri
 *  - kata kunci jadwal → minta jadwal ulang
 *  - kata kunci tanda bahaya → ESKALASI ke bidan (jalur cepat, bukan antrean)
 * Selain itu tidak ditebak: disimpan sebagai balasan bebas untuk bidan/kader.
 * Klasifikasi ini tidak memberi nasihat klinis apa pun.
 */

export type ParentReplyIntent =
  | "VISIT_OK"
  | "POSYANDU_OK"
  | "RESCHEDULE"
  | "DANGER_SIGN"
  | "CHECK_SCHEDULE"
  | "CHECK_IMMUNIZATION"
  | "CHECK_WEIGHT"
  | "GREETING"
  | "HELP"
  | "UNKNOWN";

export interface ParentReplyClassification {
  intent: ParentReplyIntent;
  /** Kode singkat yang disimpan di messages.reply_code dan ditampilkan di dashboard bidan. */
  replyCode: string;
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
  SAPAAN: "Ibu menyapa bot",
  MENU: "Ibu membuka menu bantuan bot",
};
