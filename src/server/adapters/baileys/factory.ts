import type {
  InboundWhatsAppMessage,
  Notifier,
  OutboundMessage,
  SendResult,
} from "@server/ports/notifier";
import { findPosyandu } from "@server/modules/shared/repository/posyandus";
import { SimulatedWhatsAppNotifier } from "@server/adapters/simulatedWhatsApp";
import { BaileysWhatsAppNotifier } from "@server/adapters/baileys/notifier";

let singleton: BaileysWhatsAppNotifier | null = null;

/** Instance Baileys tunggal se-proses — dipakai routes status/connect/disconnect. */
export function getBaileysNotifier(): BaileysWhatsAppNotifier {
  if (!singleton) singleton = new BaileysWhatsAppNotifier();
  return singleton;
}

/**
 * Routing per workspace (UNIDA-495): pesan untuk posyandu demo SELALU
 * simulasi, walau provider global Baileys terhubung — sesi demo publik
 * tidak boleh mengirim WA nyata ke nomor mana pun. Posyandu tak dikenal
 * juga jatuh ke simulasi (fail-closed), bukan ke transport asli.
 */
export class WorkspaceRoutedNotifier implements Notifier {
  private readonly simulated = new SimulatedWhatsAppNotifier();

  constructor(private readonly real: Notifier) {}

  async send(message: OutboundMessage): Promise<SendResult> {
    const posyandu = findPosyandu(message.posyanduId);
    if (!posyandu || posyandu.kind === "demo") {
      return this.simulated.send(message);
    }
    return this.real.send(message);
  }
}

/** Pilih provider dari env: WHATSAPP_PROVIDER=baileys → Baileys, lainnya simulasi. */
export function createNotifierFromEnv(
  onInbound?: (msg: InboundWhatsAppMessage) => void | Promise<void>,
): Notifier {
  if (process.env.WHATSAPP_PROVIDER === "baileys") {
    const notifier = getBaileysNotifier();
    if (onInbound) notifier.setInboundHandler(onInbound);
    return new WorkspaceRoutedNotifier(notifier);
  }
  return new SimulatedWhatsAppNotifier();
}

/** Provider aktif dari env (untuk endpoint status). */
export function whatsappProviderFromEnv(): string {
  return process.env.WHATSAPP_PROVIDER === "baileys" ? "baileys" : "simulated";
}
