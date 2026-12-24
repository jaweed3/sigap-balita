import type { InboundWhatsAppMessage, Notifier } from "@server/ports/notifier";
import { SimulatedWhatsAppNotifier } from "@server/adapters/simulatedWhatsApp";
import { BaileysWhatsAppNotifier } from "@server/adapters/baileys/notifier";

let singleton: BaileysWhatsAppNotifier | null = null;

/** Instance Baileys tunggal se-proses — dipakai routes status/connect/disconnect. */
export function getBaileysNotifier(): BaileysWhatsAppNotifier {
  if (!singleton) singleton = new BaileysWhatsAppNotifier();
  return singleton;
}

/** Pilih provider dari env: WHATSAPP_PROVIDER=baileys → Baileys, lainnya simulasi. */
export function createNotifierFromEnv(
  onInbound?: (msg: InboundWhatsAppMessage) => void | Promise<void>,
): Notifier {
  if (process.env.WHATSAPP_PROVIDER === "baileys") {
    const notifier = getBaileysNotifier();
    if (onInbound) notifier.setInboundHandler(onInbound);
    return notifier;
  }
  return new SimulatedWhatsAppNotifier();
}

/** Provider aktif dari env (untuk endpoint status). */
export function whatsappProviderFromEnv(): string {
  return process.env.WHATSAPP_PROVIDER === "baileys" ? "baileys" : "simulated";
}
