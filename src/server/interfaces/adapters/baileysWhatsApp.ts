import { nowIso, uuid } from "../../infrastructure/db";
import { insertMessage } from "../../repositories/messages";
import { jidToPhone, normalizePhone, phoneToJid } from "../../domain/phone";
import type { InboundWhatsAppMessage, Notifier, OutboundMessage } from "../notifier";
import { SimulatedWhatsAppNotifier } from "./simulatedWhatsApp";

export interface BaileysOptions {
  /** Folder sesi auth Baileys (creds hasil pairing QR). Default env BAILEYS_AUTH_DIR atau data/baileys-auth. */
  authDir?: string;
  /** Dipanggil untuk setiap pesan masuk dari ibu/kader (bridging ke workflow). */
  onInbound?: (msg: InboundWhatsAppMessage) => void | Promise<void>;
  log?: (...args: unknown[]) => void;
}

/**
 * Adapter WhatsApp nyata memakai Baileys (library WhatsApp Web unofficial).
 *
 * Nomor yang login adalah nomor posyandu/kader yang di-pair lewat QR
 * sekali di awal. Ibu tidak perlu aplikasi/web apa pun: pesan datang
 * dari nomor kader/posyandu yang sudah mereka kenal, balasan "1"/"2"
 * masuk lewat event messages.upsert dan diteruskan ke workflow
 * (bridging ke bidan: tampil di dashboard, tanda bahaya dieskalasikan).
 *
 * Keamanan/graceful degradation: TANPA nomor penerima yang valid,
 * tanpa pairing, atau saat Baileys/socket bermasalah, adapter ini
 * jatuh ke outbox simulasi (pesan tetap tercatat di tabel messages)
 * supaya alur demo/produksi darurat tidak pernah macet diam-diam.
 * PERHATIAN: Baileys secara teknis melanggar ToS WhatsApp untuk
 * pemakaian massal — nomor khusus terpisah wajib, volume dibatasi,
 * dan jalur resmi jangka panjang adalah WhatsApp Business API
 * (adapter lain di interface yang sama).
 */
export class BaileysWhatsAppNotifier implements Notifier {
  private socket: any = null;
  private connectPromise: Promise<any> | null = null;
  private readonly fallback = new SimulatedWhatsAppNotifier();

  constructor(private readonly opts: BaileysOptions = {}) {}

  private log(...args: unknown[]): void {
    (this.opts.log ?? console.warn)("[baileys]", ...args);
  }

  private async ensureConnected(): Promise<any> {
    if (this.socket) return this.socket;
    if (this.connectPromise) return this.connectPromise;
    this.connectPromise = (async () => {
      // Import dinamis: package bersifat opsional — tanpa terpasang,
      // send() jatuh ke simulasi, bukan crash saat boot.
      const mod: any = await import("@whiskeysockets/baileys" as any);
      const makeWASocket = mod.makeWASocket ?? mod.default?.makeWASocket ?? mod.default;
      const useMultiFileAuthState = mod.useMultiFileAuthState ?? mod.default?.useMultiFileAuthState;
      const DisconnectReason = mod.DisconnectReason ?? mod.default?.DisconnectReason;
      if (typeof makeWASocket !== "function" || typeof useMultiFileAuthState !== "function") {
        throw new Error("Export Baileys tidak dikenali (makeWASocket/useMultiFileAuthState)");
      }
      const authDir = this.opts.authDir ?? process.env.BAILEYS_AUTH_DIR ?? "data/baileys-auth";
      const { state, saveCreds } = await useMultiFileAuthState(authDir);
      const sock = makeWASocket({ auth: state, printQRInTerminal: true });
      sock.ev.on("creds.update", saveCreds);
      sock.ev.on("connection.update", (update: any) => {
        const status = update?.connection;
        if (status === "close") {
          const code = update?.lastDisconnect?.error?.output?.statusCode;
          this.log("koneksi tertutup, code:", code, code === DisconnectReason?.loggedOut ? "(perlu pairing QR ulang)" : "(akan dicoba lagi saat kirim berikutnya)");
          this.socket = null;
          this.connectPromise = null;
        } else if (status === "open") {
          this.log("terhubung sebagai nomor posyandu/kader");
        }
      });
      sock.ev.on("messages.upsert", async ({ messages }: any) => {
        for (const m of messages ?? []) {
          if (m.key?.fromMe) continue;
          const jid: string = m.key?.remoteJid ?? "";
          if (!jid.endsWith("@s.whatsapp.net")) continue; // lewati grup/broadcast/status
          const text =
            m.message?.conversation ??
            m.message?.extendedTextMessage?.text ??
            "";
          if (!text.trim()) continue;
          const fromPhone = jidToPhone(jid);
          if (!fromPhone) continue;
          try {
            await this.opts.onInbound?.({ fromPhone, body: String(text), messageId: m.key?.id ?? null });
          } catch (e) {
            this.log("gagal meneruskan balasan masuk:", e);
          }
        }
      });
      this.socket = sock;
      return sock;
    })();
    try {
      return await this.connectPromise;
    } catch (e) {
      this.connectPromise = null;
      throw e;
    }
  }

  async send(message: OutboundMessage): Promise<{ delivered: boolean; duplicate?: boolean }> {
    const phone = normalizePhone(message.recipientPhone);
    if (!phone) {
      this.log(`lewati Baileys untuk ${message.templateCode}: nomor WA penerima belum terdaftar, pakai outbox simulasi`);
      return this.fallback.send(message);
    }
    try {
      const sock = await this.ensureConnected();
      await sock.sendMessage(phoneToJid(phone), { text: message.renderedBody });
      const now = nowIso();
      const inserted = insertMessage({
        id: uuid(),
        posyandu_id: message.posyanduId,
        task_id: message.taskId,
        recipient_type: message.recipientType,
        recipient_user_id: message.recipientUserId,
        recipient_pseudonym: message.recipientPseudonym,
        channel: "WHATSAPP_BAILEYS",
        template_code: message.templateCode,
        rendered_body: message.renderedBody,
        status: "SENT",
        idempotency_key: message.idempotencyKey,
        sent_at: now,
        created_at: now,
      });
      return inserted ? { delivered: true } : { delivered: false, duplicate: true };
    } catch (e) {
      this.log(`gagal kirim Baileys (${message.templateCode}), fallback simulasi:`, e);
      return this.fallback.send(message);
    }
  }
}

/** Pilih provider dari env: WHATSAPP_PROVIDER=baileys → Baileys, lainnya simulasi. */
export function createNotifierFromEnv(
  onInbound?: (msg: InboundWhatsAppMessage) => void | Promise<void>
): Notifier {
  if (process.env.WHATSAPP_PROVIDER === "baileys") {
    return new BaileysWhatsAppNotifier({ onInbound });
  }
  return new SimulatedWhatsAppNotifier();
}
