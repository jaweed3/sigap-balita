import { existsSync, rmSync } from "node:fs";
import { join } from "node:path";
import QRCode from "qrcode";
import pino from "pino";
import { nowIso, uuid } from "../../../infrastructure/db";
import { insertMessage } from "../../../repositories/messages";
import { normalizePhone, phoneToJid } from "../../../domain/phone";
import type { InboundWhatsAppMessage, Notifier, OutboundMessage } from "../../notifier";
import { SimulatedWhatsAppNotifier } from "../simulatedWhatsApp";
import { extractInboundWhatsAppMessage, inboundMessageKind } from "./messages";
import type { BaileysConnectionStatus, BaileysOptions, BaileysStatus } from "./types";

/**
 * Import dinamis: package bersifat opsional — tanpa terpasang,
 * connect/send jatuh ke simulasi, bukan crash saat boot.
 */
async function loadBaileysModule() {
  const mod: any = await import("@whiskeysockets/baileys" as any);
  const makeWASocket = mod.makeWASocket ?? mod.default?.makeWASocket ?? mod.default;
  const useMultiFileAuthState = mod.useMultiFileAuthState ?? mod.default?.useMultiFileAuthState;
  const DisconnectReason = mod.DisconnectReason ?? mod.default?.DisconnectReason;
  const downloadMediaMessage = mod.downloadMediaMessage ?? mod.default?.downloadMediaMessage;
  if (typeof makeWASocket !== "function" || typeof useMultiFileAuthState !== "function") {
    throw new Error("Export Baileys tidak dikenali (makeWASocket/useMultiFileAuthState)");
  }
  return { makeWASocket, useMultiFileAuthState, DisconnectReason, downloadMediaMessage };
}

/**
 * Adapter WhatsApp nyata memakai Baileys (library WhatsApp Web unofficial).
 *
 * Nomor yang login adalah nomor posyandu/kader yang di-pair lewat QR —
 * bisa dari terminal, atau dari UI web (halaman Evaluasi & WA): endpoint
 * connect/disconnect + status menggerakkan koneksi yang sama. Ibu tidak
 * perlu aplikasi/web apa pun: pesan datang dari nomor posyandu/kader,
 * balasan masuk lewat messages.upsert dan diteruskan ke workflow.
 *
 * Keamanan/graceful degradation: TANPA nomor penerima yang valid, belum
 * terhubung, atau saat Baileys/socket bermasalah, adapter ini jatuh ke
 * outbox simulasi (pesan tetap tercatat di tabel messages) supaya alur
 * demo/produksi darurat tidak pernah macet diam-diam. Mengirim tidak
 * pernah membuka koneksi baru menunggu QR — pemicunya hanya endpoint
 * connect dari UI (atau reconnect diam-diam bila creds tersimpan).
 * PERHATIAN: Baileys secara teknis melanggar ToS WhatsApp untuk
 * pemakaian massal — nomor khusus terpisah wajib, volume dibatasi,
 * dan jalur resmi jangka panjang adalah WhatsApp Business API
 * (adapter lain di interface yang sama).
 */
export class BaileysWhatsAppNotifier implements Notifier {
  private socket: any = null;
  private connectPromise: Promise<any> | null = null;
  private readonly fallback = new SimulatedWhatsAppNotifier();
  private status: BaileysConnectionStatus = "disconnected";
  private phone: string | null = null;
  private qrDataUrl: string | null = null;
  private connectedAt: string | null = null;
  private lastError: string | null = null;
  private disconnecting = false;
  private sawQr = false;
  private reconnectAttempts = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly opts: BaileysOptions = {}) {}

  /** Dipakai singleton: handler masuk boleh dipasang setelah instance dibuat routes. */
  setInboundHandler(handler: (msg: InboundWhatsAppMessage) => void | Promise<void>): void {
    this.opts.onInbound = handler;
  }

  private authDir(): string {
    return this.opts.authDir ?? process.env.BAILEYS_AUTH_DIR ?? "data/baileys-auth";
  }

  private hasSavedCreds(): boolean {
    return existsSync(join(this.authDir(), "creds.json"));
  }

  getStatus(): BaileysStatus {
    return {
      status: this.status,
      phone: this.phone,
      qrDataUrl: this.qrDataUrl,
      connectedAt: this.connectedAt,
      lastError: this.lastError,
    };
  }

  /**
   * Mulai koneksi Baileys (idempoten). Resolve segera setelah socket
   * dibuat — QR/terhubung datang async lewat event; UI mem-poll getStatus.
   */
  async connect(): Promise<BaileysStatus> {
    this.disconnecting = false;
    try {
      await this.ensureConnected();
    } catch (e) {
      this.status = "error";
      this.lastError = e instanceof Error ? e.message : String(e);
    }
    return this.getStatus();
  }

  /** Logout dari WhatsApp + hapus kredensial lokal, agar pindai QR berikutnya bersih. */
  async disconnect(): Promise<BaileysStatus> {
    this.disconnecting = true;
    try {
      if (this.socket) {
        try { await this.socket.logout(); } catch { /* socket mungkin sudah mati */ }
        try { this.socket.ws?.close(); } catch { /* abaikan */ }
        try { this.socket.end?.(undefined); } catch { /* abaikan */ }
      }
    } finally {
      if (this.reconnectTimer !== undefined) clearTimeout(this.reconnectTimer);
      this.socket = null;
      this.connectPromise = null;
      this.phone = null;
      this.qrDataUrl = null;
      this.connectedAt = null;
      this.lastError = null;
      this.sawQr = false;
      this.reconnectAttempts = 0;
      this.status = "disconnected";
      this.disconnecting = false;
      try { rmSync(this.authDir(), { recursive: true, force: true }); } catch { /* folder mungkin belum ada */ }
    }
    return this.getStatus();
  }

  private log(...args: unknown[]): void {
    (this.opts.log ?? console.warn)("[baileys]", ...args);
  }

  private async ensureConnected(): Promise<any> {
    if (this.socket) return this.socket;
    if (this.connectPromise) return this.connectPromise;
    this.status = "connecting";
    this.lastError = null;
    this.connectPromise = (async () => {
      const { makeWASocket, useMultiFileAuthState, DisconnectReason } = await loadBaileysModule();
      const { state, saveCreds } = await useMultiFileAuthState(this.authDir());
      // Logger Baileys dimatikan: log bawaannya membocorkan material pairing ke log server.
      const sock = makeWASocket({ auth: state, printQRInTerminal: false, logger: pino({ level: "silent" }) });
      sock.ev.on("creds.update", saveCreds);
      sock.ev.on("connection.update", (update: any) => this.handleConnectionUpdate(sock, update, DisconnectReason?.loggedOut));
      sock.ev.on("messages.upsert", ({ messages }: any) => this.handleMessagesUpsert(messages));
      this.socket = sock;
      return sock;
    })();
    try {
      return await this.connectPromise;
    } catch (e) {
      this.connectPromise = null;
      if (this.status === "connecting") this.status = "error";
      throw e;
    }
  }

  /** Transisi status koneksi Baileys: QR → pairing → connected/close (reconnect). */
  private async handleConnectionUpdate(sock: any, update: any, loggedOutCode: unknown): Promise<void> {
    if (typeof update.qr === "string" && update.qr) {
      this.status = "qr";
      this.sawQr = true;
      try {
        this.qrDataUrl = await QRCode.toDataURL(update.qr, { margin: 1, width: 280 });
      } catch (e) {
        this.log("gagal me-render QR:", e);
      }
    } else if (update?.connection === "connecting" && this.status !== "connected") {
      // QR sudah terindai (atau pairing lama disambung ulang): tetap
      // tampil sebagai proses yang sedang berjalan, bukan "belum
      // terhubung" — bedakan "pairing" dari "connecting" biasa.
      this.status = this.sawQr ? "pairing" : "connecting";
    }
    const status = update?.connection;
    if (status === "open") {
      this.status = "connected";
      this.sawQr = false;
      this.reconnectAttempts = 0;
      if (this.reconnectTimer !== undefined) clearTimeout(this.reconnectTimer);
      this.qrDataUrl = null;
      this.lastError = null;
      this.connectedAt = nowIso();
      const rawId: string | undefined = sock.user?.id;
      this.phone = rawId ? normalizePhone(rawId.split(/[:@]/)[0]) : null;
      this.log("terhubung sebagai nomor posyandu/kader", this.phone ?? "");
    } else if (status === "close") {
      const code = update?.lastDisconnect?.error?.output?.statusCode;
      const loggedOut = code === loggedOutCode;
      this.log("koneksi tertutup, code:", code, loggedOut ? "(sesi keluar — perlu pairing QR ulang)" : "(menyalakan ulang…)");
      this.socket = null;
      this.connectPromise = null;
      this.phone = null;
      this.qrDataUrl = null;
      this.connectedAt = null;
      if (this.disconnecting) {
        this.status = "disconnected";
        this.sawQr = false;
      } else if (loggedOut) {
        this.status = "error";
        this.sawQr = false;
        this.lastError = "Sesi WhatsApp sudah keluar. Hubungkan ulang untuk pindai QR baru.";
        // Kredensial mati — bersihkan agar connect berikutnya QR segar,
        // bukan loop 401 dari creds basi.
        try { rmSync(this.authDir(), { recursive: true, force: true }); } catch { /* abaikan */ }
      } else if (this.reconnectAttempts < 10) {
        // Termasuk 515 "restart required" yang selalu datang tepat
        // setelah pairing berhasil: creds sudah tersimpan, socket
        // baru langsung open tanpa QR ulang. Status tetap proses
        // berjalan (connecting/pairing), tidak jatuh ke disconnected.
        this.reconnectAttempts++;
        this.status = this.sawQr ? "pairing" : "connecting";
        this.lastError = null;
        const delay = Math.min(1000 * this.reconnectAttempts, 5000);
        this.reconnectTimer = setTimeout(() => {
          void this.ensureConnected().catch(() => { /* status tertangani di handler close berikutnya */ });
        }, delay);
      } else {
        this.status = "disconnected";
        this.sawQr = false;
        this.lastError = `Koneksi tidak stabil (berhenti di code ${code ?? "?"} setelah beberapa kali mencoba). Tekan Hubungkan untuk mencoba lagi.`;
      }
    }
  }

  /** Teruskan balasan masuk (pesan dari ibu/kader) ke handler workflow. */
  private async handleMessagesUpsert(messages: any[]): Promise<void> {
    this.log(`messages.upsert masuk: ${messages?.length ?? 0} pesan`);
    for (const m of messages ?? []) {
      const inbound = extractInboundWhatsAppMessage(m);
      if (!inbound) {
        // Diagnostik: setiap pesan yang terlewat dicatat alasannya — tidak ada yang hilang diam-diam.
        const rawJid = String(m.key?.remoteJid ?? "");
        const domain = rawJid.includes("@") ? rawJid.split("@")[1] : "(tanpa domain)";
        const digits = rawJid.split("@")[0].replace(/\D/g, "");
        this.log(
          `pesan masuk terlewati dari •••${digits.slice(-4) || "?"} (jid-domain=${domain}, fromMe=${m.key?.fromMe === true ? "ya" : "tidak"}) — jenis: ${inboundMessageKind(m)}`,
        );
        continue;
      }
      // Voice note: unduh audionya di sini (butuh socket) sebelum diteruskan ke STT/service.
      if (inbound.audio) {
        const meta = m.message?.audioMessage ?? {};
        this.log(
          `voice note masuk dari •••${inbound.fromPhone.slice(-4)} (${meta.seconds ?? "?"} detik, ${meta.mimetype ?? "audio"}, ptt=${meta.ptt === true ? "ya" : "tidak"})`,
        );
      }
      if (inbound.audio && inbound.audio.bytes.length === 0) {
        try {
          const mod = await loadBaileysModule();
          if (typeof mod.downloadMediaMessage === "function") {
            const buf: any = await mod.downloadMediaMessage(m, "buffer", {}, { logger: undefined });
            if (buf) {
              inbound.audio.bytes = new Uint8Array(buf);
              this.log(`voice note terunduh: ${inbound.audio.bytes.length} bytes dari •••${inbound.fromPhone.slice(-4)}`);
            } else {
              this.log(`voice note dari •••${inbound.fromPhone.slice(-4)}: unduhan kosong`);
            }
          }
        } catch (e) {
          this.log("gagal mengunduh voice note:", e);
        }
      }
      try {
        await this.opts.onInbound?.(inbound);
      } catch (e) {
        this.log("gagal meneruskan balasan masuk:", e);
      }
    }
  }

  async send(message: OutboundMessage): Promise<{ delivered: boolean; duplicate?: boolean }> {
    const phone = normalizePhone(message.recipientPhone);
    if (!phone) {
      this.log(`lewati Baileys untuk ${message.templateCode}: nomor WA penerima belum terdaftar, pakai outbox simulasi`);
      return this.fallback.send(message);
    }
    if (this.status !== "connected" || !this.socket) {
      // Jangan pernah menunggu QR dari jalur kirim. Bila creds tersimpan,
      // mulai reconnect di latar; pesan ini tetap aman ke outbox simulasi.
      if (this.hasSavedCreds() && !this.socket && !this.connectPromise) {
        void this.ensureConnected().catch(() => { /* status tercatat di getStatus */ });
      }
      return this.fallback.send(message);
    }
    try {
      await this.socket.sendMessage(phoneToJid(phone), { text: message.renderedBody });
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
