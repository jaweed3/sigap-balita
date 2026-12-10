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

export type ParentReplyIntent = "VISIT_OK" | "POSYANDU_OK" | "RESCHEDULE" | "DANGER_SIGN" | "UNKNOWN";

export interface ParentReplyClassification {
  intent: ParentReplyIntent;
  /** Kode singkat yang disimpan di messages.reply_code dan ditampilkan di dashboard bidan. */
  replyCode: string;
}

const DANGER_KEYWORDS = [
  "sesak", "napas cepat", "tidak bisa napas", "kejang", "demam tinggi", "panas tinggi",
  "tidak mau makan", "tidak mau minum", "muntah terus", "diare terus", "lemas",
  "biru", "tidak sadar", "pingsan", "berdarah", "bengkak", "tidak buang air",
];

const RESCHEDULE_KEYWORDS = [
  "jadwal ulang", "reschedule", "besok", "minggu depan", "bulan depan",
  "tidak bisa", "nggak bisa", "halangan", "sedang kerja", "lagi kerja",
  "di luar kota", "pulang kampung", "anak tidur", "anak rewel",
];

export function classifyParentReply(body: string): ParentReplyClassification {
  const text = body.trim().toLowerCase();
  if (text === "1") return { intent: "VISIT_OK", replyCode: "1" };
  if (text === "2") return { intent: "POSYANDU_OK", replyCode: "2" };
  if (DANGER_KEYWORDS.some((k) => text.includes(k))) {
    return { intent: "DANGER_SIGN", replyCode: "DANGER" };
  }
  if (RESCHEDULE_KEYWORDS.some((k) => text.includes(k))) {
    return { intent: "RESCHEDULE", replyCode: "RESCHEDULE" };
  }
  return { intent: "UNKNOWN", replyCode: body.trim().slice(0, 120) || "?" };
}

/** Label bahasa polos kode balasan ibu untuk dashboard bidan/kader. */
export const PARENT_REPLY_LABEL: Record<string, string> = {
  "1": "Ibu setuju dikunjungi kader",
  "2": "Ibu akan datang ke posyandu/pustu",
  RESCHEDULE: "Ibu minta jadwal ulang",
  DANGER: "Tanda bahaya dari ibu — eskalasi ke bidan",
};
