import { nowIso, uuid } from "../../infrastructure/db";
import { insertMessage } from "../../repositories/messages";
import type { Notifier, OutboundMessage } from "../notifier";

/**
 * Adapter simulasi WhatsApp untuk demo: pesan disimpan sebagai outbox
 * berkirim `SENT_SIMULATED`, tidak ada HTTP keluar. Implementasi produksi
 * (WhatsApp Business API) mengganti adapter ini tanpa menyentuh services.
 */
export class SimulatedWhatsAppNotifier implements Notifier {
  async send(message: OutboundMessage): Promise<{ delivered: boolean; duplicate?: boolean }> {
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
      status: "SENT_SIMULATED",
      idempotency_key: message.idempotencyKey,
      sent_at: now,
      created_at: now,
    });
    return inserted ? { delivered: true } : { delivered: false, duplicate: true };
  }
}
