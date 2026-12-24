/** Tipe status & opsi koneksi adapter Baileys. */
import type { InboundWhatsAppMessage } from "@server/ports/notifier";

export interface BaileysOptions {
  /** Folder sesi auth Baileys (creds hasil pairing QR). Default env BAILEYS_AUTH_DIR atau data/baileys-auth. */
  authDir?: string;
  /** Dipanggil untuk setiap pesan masuk dari ibu/kader (bridging ke workflow). */
  onInbound?: (msg: InboundWhatsAppMessage) => void | Promise<void>;
  log?: (...args: unknown[]) => void;
}

export type BaileysConnectionStatus =
  "disconnected" | "connecting" | "qr" | "pairing" | "connected" | "error";

export interface BaileysStatus {
  status: BaileysConnectionStatus;
  /** Nomor yang terhubung (format kanonik 62…), bila sudah connected. */
  phone: string | null;
  /** QR pairing sebagai data URL PNG untuk UI, bila sedang menunggu pindai. */
  qrDataUrl: string | null;
  connectedAt: string | null;
  lastError: string | null;
}
