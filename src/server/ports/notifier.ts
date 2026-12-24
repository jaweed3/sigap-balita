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
  /**
   * Voice note: bytes diisi adapter transport (Baileys
   * downloadMediaMessage) sebelum diteruskan — hanya bila metadata
   * dalam batas dan pengirim punya undangan pendataan aktif
   * (UNIDA-514). oversized=true berarti ditolak sebelum unduh/STT.
   */
  audio?: {
    bytes: Uint8Array;
    mimeType?: string;
    seconds?: number | null;
    fileLength?: number | null;
    oversized?: boolean;
  } | null;
}

/**
 * Hasil kirim yang jujur:
 * - delivered=true HANYA bila transport WA nyata menerima pesan.
 * - queued=true bila pesan tercatat di outbox (provider simulasi / fallback)
 *   tetapi belum terkirim ke WA mana pun — pemanggil tidak boleh melaporkannya sebagai "terkirim".
 * - duplicate=true bila idempotency_key yang sama sudah pernah tercatat (tidak dikirim ulang).
 */
export interface SendResult {
  delivered: boolean;
  queued?: boolean;
  duplicate?: boolean;
}

export interface Notifier {
  send(message: OutboundMessage): Promise<SendResult>;
}
