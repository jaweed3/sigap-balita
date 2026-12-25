import { rmSync } from "node:fs";
import QRCode from "qrcode";
import pino from "pino";
import { nowIso } from "@server/infrastructure/db";
import { normalizePhone } from "@server/modules/children/domain/phone";
import type { BaileysStatus } from "@server/adapters/baileys/types";
import { loadBaileysModule } from "@server/adapters/baileys/notifier/loader";
import {
  notifierStatus,
  resolveAuthDir,
  type NotifierContext,
} from "@server/adapters/baileys/notifier/context";
import { handleMessagesUpsert } from "@server/adapters/baileys/notifier/inbound";
import { flushQueuedOutbox } from "@server/adapters/baileys/notifier/outbox";

/**
 * Mulai koneksi Baileys (idempoten). Resolve segera setelah socket
 * dibuat — QR/terhubung datang async lewat event; UI mem-poll getStatus.
 */
export async function connectNotifier(
  ctx: NotifierContext,
): Promise<BaileysStatus> {
  ctx.state.disconnecting = false;
  try {
    await ensureConnected(ctx);
  } catch (e) {
    ctx.state.status = "error";
    ctx.state.lastError = e instanceof Error ? e.message : String(e);
  }
  return notifierStatus(ctx.state);
}

/** Logout dari WhatsApp + hapus kredensial lokal, agar pindai QR berikutnya bersih. */
export async function disconnectNotifier(
  ctx: NotifierContext,
): Promise<BaileysStatus> {
  ctx.state.disconnecting = true;
  try {
    if (ctx.state.socket) {
      try {
        await ctx.state.socket.logout();
      } catch (e) {
        ctx.log("logout socket gagal (socket mungkin sudah mati):", e);
      }
      try {
        ctx.state.socket.ws?.close();
      } catch (e) {
        ctx.log("close websocket gagal:", e);
      }
      try {
        ctx.state.socket.end?.(undefined);
      } catch (e) {
        ctx.log("end socket gagal:", e);
      }
    }
  } finally {
    if (ctx.state.reconnectTimer !== undefined)
      clearTimeout(ctx.state.reconnectTimer);
    ctx.state.socket = null;
    ctx.state.connectPromise = null;
    ctx.state.phone = null;
    ctx.state.qrDataUrl = null;
    ctx.state.connectedAt = null;
    ctx.state.lastError = null;
    ctx.state.sawQr = false;
    ctx.state.reconnectAttempts = 0;
    ctx.state.status = "disconnected";
    ctx.state.disconnecting = false;
    try {
      rmSync(resolveAuthDir(ctx.opts), { recursive: true, force: true });
    } catch (e) {
      ctx.log("hapus kredensial lokal gagal:", e);
    }
  }
  return notifierStatus(ctx.state);
}

export async function ensureConnected(ctx: NotifierContext): Promise<any> {
  if (ctx.state.socket) return ctx.state.socket;
  if (ctx.state.connectPromise) return ctx.state.connectPromise;
  ctx.state.status = "connecting";
  ctx.state.lastError = null;
  ctx.state.connectPromise = (async () => {
    const { makeWASocket, useMultiFileAuthState, DisconnectReason } =
      await loadBaileysModule();
    const { state, saveCreds } = await useMultiFileAuthState(
      resolveAuthDir(ctx.opts),
    );
    // Logger Baileys dimatikan: log bawaannya membocorkan material pairing ke log server.
    const sock = makeWASocket({
      auth: state,
      printQRInTerminal: false,
      logger: pino({ level: "silent" }),
    });
    sock.ev.on("creds.update", saveCreds);
    sock.ev.on("connection.update", (update: any) =>
      handleConnectionUpdate(ctx, sock, update, DisconnectReason?.loggedOut),
    );
    sock.ev.on("messages.upsert", ({ messages }: any) =>
      handleMessagesUpsert(ctx, messages),
    );
    ctx.state.socket = sock;
    return sock;
  })();
  try {
    return await ctx.state.connectPromise;
  } catch (e) {
    ctx.state.connectPromise = null;
    if (ctx.state.status === "connecting") ctx.state.status = "error";
    throw e;
  }
}

/** Transisi status koneksi Baileys: QR → pairing → connected/close (reconnect). */
export async function handleConnectionUpdate(
  ctx: NotifierContext,
  sock: any,
  update: any,
  loggedOutCode: unknown,
): Promise<void> {
  if (typeof update.qr === "string" && update.qr) {
    ctx.state.status = "qr";
    ctx.state.sawQr = true;
    try {
      ctx.state.qrDataUrl = await QRCode.toDataURL(update.qr, {
        margin: 1,
        width: 280,
      });
    } catch (e) {
      ctx.log("gagal me-render QR:", e);
    }
  } else if (
    update?.connection === "connecting" &&
    ctx.state.status !== "connected"
  ) {
    // QR sudah terindai (atau pairing lama disambung ulang): tetap
    // tampil sebagai proses yang sedang berjalan, bukan "belum
    // terhubung" — bedakan "pairing" dari "connecting" biasa.
    ctx.state.status = ctx.state.sawQr ? "pairing" : "connecting";
  }
  const status = update?.connection;
  if (status === "open") {
    ctx.state.status = "connected";
    ctx.state.sawQr = false;
    ctx.state.reconnectAttempts = 0;
    if (ctx.state.reconnectTimer !== undefined)
      clearTimeout(ctx.state.reconnectTimer);
    ctx.state.qrDataUrl = null;
    ctx.state.lastError = null;
    ctx.state.connectedAt = nowIso();
    const rawId: string | undefined = sock.user?.id;
    ctx.state.phone = rawId ? normalizePhone(rawId.split(/[:@]/)[0]) : null;
    ctx.log("terhubung sebagai nomor posyandu/kader", ctx.state.phone ?? "");
    // Koneksi pulih: kirim pesan yang sempat antre QUEUED_NOT_SENT.
    void flushQueuedOutbox(ctx).catch((e) => {
      ctx.log("flush outbox sesudah connect gagal:", e);
    });
  } else if (status === "close") {
    const code = update?.lastDisconnect?.error?.output?.statusCode;
    const loggedOut = code === loggedOutCode;
    ctx.log(
      "koneksi tertutup, code:",
      code,
      loggedOut
        ? "(sesi keluar — perlu pairing QR ulang)"
        : "(menyalakan ulang…)",
    );
    ctx.state.socket = null;
    ctx.state.connectPromise = null;
    ctx.state.phone = null;
    ctx.state.qrDataUrl = null;
    ctx.state.connectedAt = null;
    if (ctx.state.disconnecting) {
      ctx.state.status = "disconnected";
      ctx.state.sawQr = false;
    } else if (loggedOut) {
      ctx.state.status = "error";
      ctx.state.sawQr = false;
      ctx.state.lastError =
        "Sesi WhatsApp sudah keluar. Hubungkan ulang untuk pindai QR baru.";
      // Kredensial mati — bersihkan agar connect berikutnya QR segar,
      // bukan loop 401 dari creds basi.
      try {
        rmSync(resolveAuthDir(ctx.opts), { recursive: true, force: true });
      } catch (e) {
        ctx.log("hapus kredensial mati gagal:", e);
      }
    } else if (ctx.state.reconnectAttempts < 10) {
      // Termasuk 515 "restart required" yang selalu datang tepat
      // setelah pairing berhasil: creds sudah tersimpan, socket
      // baru langsung open tanpa QR ulang. Status tetap proses
      // berjalan (connecting/pairing), tidak jatuh ke disconnected.
      ctx.state.reconnectAttempts++;
      ctx.state.status = ctx.state.sawQr ? "pairing" : "connecting";
      ctx.state.lastError = null;
      const delay = Math.min(1000 * ctx.state.reconnectAttempts, 5000);
      ctx.state.reconnectTimer = setTimeout(() => {
        void ensureConnected(ctx).catch((e) => {
          ctx.log("reconnect dari timer gagal:", e);
        });
      }, delay);
    } else {
      // Reconnect habis = error yang terlihat (UI + /ready), bukan
      // disconnected diam-diam; pesan tetap antre di outbox.
      ctx.state.status = "error";
      ctx.state.sawQr = false;
      ctx.state.lastError = `Koneksi tidak stabil (berhenti di code ${code ?? "?"} setelah beberapa kali mencoba). Tekan Hubungkan untuk mencoba lagi.`;
      ctx.log("PERINGATAN: reconnect Baileys berhenti,", ctx.state.lastError);
    }
  }
}
