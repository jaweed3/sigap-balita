import { nowIso, uuid } from "@server/infrastructure/db";
import { insertMessage } from "@server/modules/messages/repository/messages";
import type {
  Notifier,
  OutboundMessage,
  SendResult,
} from "@server/ports/notifier";

/**
 * Outbox simulasi untuk demo: pesan tercatat (status QUEUED_SIMULATED,
 * sent_at kosong) dan selalu `delivered: false, queued: true` —
 * tidak ada HTTP keluar dan tidak ada yang mengklaim pesan terkirim.
 */
export class SimulatedWhatsAppNotifier implements Notifier {
  async send(message: OutboundMessage): Promise<SendResult> {
    const now = nowIso();
    const inserted = insertMessage({
      id: uuid(),
      posyandu_id: message.posyanduId,
      task_id: message.taskId,
      recipient_type: message.recipientType,
      recipient_user_id: message.recipientUserId,
      recipient_pseudonym: message.recipientPseudonym,
      template_code: message.templateCode,
      rendered_body: message.renderedBody,
      status: "QUEUED_SIMULATED",
      idempotency_key: message.idempotencyKey,
      sent_at: null,
      created_at: now,
    });
    return inserted
      ? { delivered: false, queued: true }
      : { delivered: false, duplicate: true };
  }
}
