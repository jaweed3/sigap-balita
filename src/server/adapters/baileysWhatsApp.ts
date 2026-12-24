/**
 * Adapter WhatsApp Baileys — barrel publik.
 * Implementasi terpecah per tanggung jawab di folder baileys/:
 * types, messages (parsing pesan masuk), notifier (koneksi + kirim), factory.
 */
export { BaileysWhatsAppNotifier } from "@server/adapters/baileys/notifier";
export {
  getBaileysNotifier,
  createNotifierFromEnv,
  whatsappProviderFromEnv,
} from "@server/adapters/baileys/factory";
export type {
  BaileysConnectionStatus,
  BaileysOptions,
  BaileysStatus,
} from "@server/adapters/baileys/types";
