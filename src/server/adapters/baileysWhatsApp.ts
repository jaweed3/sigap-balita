/**
 * Adapter WhatsApp Baileys — barrel publik.
 * Implementasi terpecah per tanggung jawab di folder baileys/:
 * types, messages (parsing pesan masuk), notifier (koneksi + kirim), factory.
 */
export { BaileysWhatsAppNotifier } from "./baileys/notifier";
export {
  getBaileysNotifier,
  createNotifierFromEnv,
  whatsappProviderFromEnv,
} from "./baileys/factory";
export type {
  BaileysConnectionStatus,
  BaileysOptions,
  BaileysStatus,
} from "./baileys/types";
