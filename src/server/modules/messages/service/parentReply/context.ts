// Konteks bersama alur balasan WA ibu: satu objek diteruskan antar fase
// (gerbang voice → identitas → guard → register → seleksi anak → efek → jawaban).
import { uuid } from "@server/infrastructure/db";
import type { InboundWhatsAppMessage, Notifier } from "@server/ports/notifier";
import type { ParentReplyClassification } from "@server/modules/messages/domain/parentReply";
import type { RegisterDraft } from "@server/modules/messages/domain/parentRegister";

/** Input satu balasan masuk (Baileys onInbound / endpoint demo). */
export interface ParentReplyInput {
  posyanduId?: string | null;
  taskId?: string | null;
  fromPhone?: string | null;
  body: string;
  messageId?: string | null;
  audio?: InboundWhatsAppMessage["audio"];
}

/** Draf sesi percakapan (wa_conversations.draft_json) untuk alur register WA. */
export type ConvDraft = RegisterDraft & {
  stage?: string;
  invitedAt?: string;
  newRegistration?: boolean;
  submittedAt?: string;
  via?: string;
};

/** Fungsi kirim balasan bot ke ibu (dipakai semua fase jawaban). */
export type SendReplyFn = (
  templateCode: string,
  text: string,
  recipientPseudonym: string | null,
) => Promise<boolean>;

export interface ReplyContext {
  input: ParentReplyInput;
  phone: string | null;
  now: string;
  bodyText: string;
  intent: ParentReplyClassification["intent"];
  replyCode: ParentReplyClassification["replyCode"];
  earlyDraft: ConvDraft | null;
  candidates: any[];
  task: any;
  identityAmbiguous: boolean;
  posyanduId: string | null;
  newRegActive: boolean;
  newRegSubmitted: boolean;
  sendReply: SendReplyFn;
}

/**
 * Pembuat sendReply: membaca field ctx TERKINI saat dipanggil (task/intent/
 * posyandu berubah antar fase), dengan idempotencyKey per pesan transport.
 */
export function makeSendReply(
  ctx: ReplyContext,
  notifier: Notifier,
): SendReplyFn {
  return async (templateCode, text, recipientPseudonym) => {
    if (!ctx.phone || !ctx.posyanduId) return false;
    const idempotencyKey = ctx.input.messageId
      ? `wa-reply:${ctx.input.messageId}`
      : ctx.intent === "DANGER_SIGN"
        ? uuid()
        : `wa-reply:${ctx.phone}:${templateCode}:${ctx.now.slice(0, 10)}`;
    const res = await notifier.send({
      posyanduId: ctx.posyanduId,
      taskId: ctx.task?.id ?? null,
      recipientType: "PARENT",
      recipientUserId: null,
      recipientPseudonym,
      recipientPhone: ctx.phone,
      templateCode,
      renderedBody: text,
      idempotencyKey,
    });
    return res.delivered;
  };
}
