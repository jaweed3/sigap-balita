/**
 * Label kanonis bersama server dan UI untuk draf pengingat. Satu sumber
 * kebenaran agar status, alasan tindak lanjut, dan pengiriman tidak bergeser
 * antara respons aksi, GET draf, dan reload dari ringkasan.
 */

export const FOLLOW_UP_REASONS = [
  "TINDAK_LANJUT_UMUM",
  "TIDAK_DITIMBANG",
  "BERAT_TIDAK_NAIK",
  "IMUNISASI",
] as const;

export type FollowUpReason = (typeof FOLLOW_UP_REASONS)[number];

export const FOLLOW_UP_REASON_LABELS: Record<FollowUpReason, string> = {
  TINDAK_LANJUT_UMUM: "Pengingat layanan umum",
  TIDAK_DITIMBANG: "Penimbangan belum tercatat",
  BERAT_TIDAK_NAIK: "Verifikasi hasil timbang",
  IMUNISASI: "Imunisasi sesuai jadwal",
};

export const REMINDER_DRAFT_STATUS_LABELS: Record<string, string> = {
  PENDING_MIDWIFE_APPROVAL: "Menunggu persetujuan bidan",
  EDITED: "Sudah diedit bidan",
  REJECTED: "Ditolak bidan",
  APPROVED: "Disetujui bidan",
};

export const REMINDER_DRAFT_SOURCE_LABELS: Record<string, string> = {
  LLM_TOOL: "Draf dari agen",
  DETERMINISTIC_FALLBACK: "Draf otomatis",
  MIDWIFE_EDITED: "Diedit bidan",
};

/** Keadaan outbox simulasi: pesan tercatat, belum terkirim ke WhatsApp. */
export const OUTBOX_SIMULASI_LABEL =
  "Tercatat di outbox simulasi, belum terkirim ke WhatsApp";

export const REMINDER_DRAFT_PENGIRIMAN_LABELS = {
  APPROVED: OUTBOX_SIMULASI_LABEL,
  REJECTED: "Ditolak, tidak ada pesan masuk outbox",
  PENDING: "Menunggu persetujuan, belum ada pesan masuk outbox",
} as const;

/** Label pengiriman yang jujur untuk satu status draf, tanpa kode teknis. */
export function reminderDraftPengirimanLabel(status: string): string {
  if (status === "REJECTED") return REMINDER_DRAFT_PENGIRIMAN_LABELS.REJECTED;
  if (status === "APPROVED") return REMINDER_DRAFT_PENGIRIMAN_LABELS.APPROVED;
  return REMINDER_DRAFT_PENGIRIMAN_LABELS.PENDING;
}

/** Label alasan tindak lanjut dari kode kanonis, dengan fallback bahasa bidan. */
export function followUpReasonLabel(code: unknown): string {
  return (
    FOLLOW_UP_REASON_LABELS[code as FollowUpReason] ??
    FOLLOW_UP_REASON_LABELS.TINDAK_LANJUT_UMUM
  );
}
