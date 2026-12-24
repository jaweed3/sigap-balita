import { nowIso, uuid } from "@server/infrastructure/db";
import { insertMessage } from "@server/modules/messages/repository/messages";
import type { OutboundMessage, SendResult } from "@server/ports/notifier";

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
