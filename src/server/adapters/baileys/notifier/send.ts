import {
  normalizePhone,
  phoneToJid,
} from "@server/modules/children/domain/phone";
import type { OutboundMessage, SendResult } from "@server/ports/notifier";
import { ensureConnected } from "@server/adapters/baileys/notifier/connection";
import {
  hasSavedCreds,
  type NotifierContext,
} from "@server/adapters/baileys/notifier/context";
import {
  queueNotSent,
  recordSent,
} from "@server/adapters/baileys/notifier/outbox";

/**
 * Kirim satu pesan keluar: hanya via socket yang sudah connected;
 * selain itu dicatat di outbox sebagai belum terkirim (tidak pernah
 * menunggu QR/pairing dari jalur kirim).
 */
export async function sendViaBaileys(
  ctx: NotifierContext,
  message: OutboundMessage,
): Promise<SendResult> {
  const phone = normalizePhone(message.recipientPhone);
  if (!phone) {
    ctx.log(
      `lewati Baileys untuk ${message.templateCode}: nomor WA penerima belum terdaftar, catat di outbox (belum terkirim)`,
    );
    return queueNotSent(message);
  }
  if (ctx.state.status !== "connected" || !ctx.state.socket) {
    if (hasSavedCreds(ctx) && !ctx.state.socket && !ctx.state.connectPromise) {
      void ensureConnected(ctx).catch((e) => {
        ctx.log("reconnect dari jalur kirim gagal:", e);
      });
    }
    return queueNotSent(message);
  }
  try {
    await ctx.state.socket.sendMessage(phoneToJid(phone), {
      text: message.renderedBody,
    });
    return recordSent(message);
  } catch (e) {
    ctx.log(
      `gagal kirim Baileys (${message.templateCode}), catat di outbox (belum terkirim):`,
      e,
    );
    return queueNotSent(message);
  }
}
