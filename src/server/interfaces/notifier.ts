/**
 * Interface komunikasi WhatsApp keluar + masuk.
 * Implementasi: simulasi (default demo) atau Baileys (WA Web unofficial,
 * nomor posyandu/kader yang login via QR) — services tidak berubah
 * saat provider diganti, cukup lewat env WHATSAPP_PROVIDER.
 */
export interface OutboundMessage {
  posyanduId: string;
  taskId: string | null;
  recipientType: "KADER" | "PARENT";
  recipientUserId: string | null;
  recipientPseudonym: string | null;
  /** Nomor WA penerima format bebas (dinormalisasi adapter ke 62…). Null = belum ada nomor terdaftar → adapter fallback simulasi. */
  recipientPhone?: string | null;
  templateCode: string;
  renderedBody: string;
  idempotencyKey: string;
}

export interface InboundWhatsAppMessage {
  /** Nomor pengirim format bebas dari transport (dinormalisasi di service). */
  fromPhone: string;
  body: string;
  messageId?: string | null;
  /** Voice note: bytes diisi adapter transport (Baileys downloadMediaMessage) sebelum diteruskan. */
  audio?: { bytes: Uint8Array; mimeType?: string } | null;
}

export interface Notifier {
  send(message: OutboundMessage): Promise<{ delivered: boolean; duplicate?: boolean }>;
}
