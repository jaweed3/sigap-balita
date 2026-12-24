import { nowIso, uuid } from "@server/infrastructure/db";
import {
  normalizePhone,
  phoneToJid,
} from "@server/modules/children/domain/phone";
import {
  insertMessage,
  listQueuedNotSent,
  markMessageSent,
} from "@server/modules/messages/repository/messages";
import type { OutboundMessage, SendResult } from "@server/ports/notifier";
import type { NotifierContext } from "@server/adapters/baileys/notifier/context";

/**
 * Catat pesan di outbox dan nyatakan dengan jujur: belum terkirim ke WA mana pun.
 * Status QUEUED_NOT_SENT membedakannya dari mode simulasi demo
 * (QUEUED_SIMULATED): di sinilah bidan melihat pesan gagal terkirim sungguhan
 * (nomor belum terdaftar, WA belum terhubung, atau kirim error).
 */
export async function queueNotSent(
  message: OutboundMessage,
): Promise<SendResult> {
  const now = nowIso();
  const inserted = insertMessage({
    id: uuid(),
    posyandu_id: message.posyanduId,
    task_id: message.taskId,
    recipient_type: message.recipientType,
    recipient_user_id: message.recipientUserId,
    recipient_pseudonym: message.recipientPseudonym,
    recipient_phone: normalizePhone(message.recipientPhone),
    channel: "WA_OUTBOX",
    template_code: message.templateCode,
    rendered_body: message.renderedBody,
    status: "QUEUED_NOT_SENT",
    idempotency_key: message.idempotencyKey,
    sent_at: null,
    created_at: now,
  });
  return inserted
    ? { delivered: false, queued: true }
    : { delivered: false, duplicate: true };
}

/** Catat pesan yang benar-benar terkirim via Baileys; hasil jujur soal duplikat idempotensi. */
export function recordSent(message: OutboundMessage): SendResult {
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
}

/**
 * Flush outbox QUEUED_NOT_SENT lewat socket yang sudah connected
 * (UNIDA-497): dipanggil saat koneksi open + berkala dari scheduler
 * boot. Idempoten per baris (status berubah SENT sesudah socket
 * menerima); baris tanpa nomor tujuan dilewati dan tetap antre agar
 * bidan melihatnya di log WA. Mengembalikan jumlah terkirim.
 */
export async function flushQueuedOutbox(ctx: NotifierContext): Promise<number> {
  if (ctx.state.status !== "connected" || !ctx.state.socket) return 0;
  if (ctx.state.flushingOutbox) return 0;
  ctx.state.flushingOutbox = true;
  let sent = 0;
  try {
    for (const row of listQueuedNotSent(50)) {
      const phone = normalizePhone(row.phone);
      if (!phone || !row.rendered_body) continue;
      try {
        await ctx.state.socket.sendMessage(phoneToJid(phone), {
          text: row.rendered_body,
        });
        markMessageSent(row.id, nowIso());
        sent++;
      } catch (e) {
        ctx.log(
          `flush outbox gagal untuk ${row.template_code} (tetap antre):`,
          e,
        );
        break;
      }
    }
  } finally {
    ctx.state.flushingOutbox = false;
  }
  if (sent > 0) ctx.log(`flush outbox: ${sent} pesan antre terkirim`);
  return sent;
}
