// Fase register WA + cabang tanpa record anak: teruskan ke handleRegisterFlow
// (selain tanda bahaya), atau arahkan generik — tanpa record anak tidak ada
// tugas/rujukan yang bisa dibuat.
import { audit } from "@server/modules/shared/repository/audit";
import {
  buildMotherReply,
  buildRegisterRetryText,
} from "@server/modules/messages/domain/parentBot";
import { findPosyandu } from "@server/modules/shared/repository/posyandus";
import { findUserByRole } from "@server/modules/users/repository/users";
import type { RegisterExtractor } from "@server/ports/registerExtractor";
import {
  handleRegisterFlow,
  type ParentReplyResult,
} from "@server/modules/messages/service/registerFlow";
import type { ReplyContext } from "@server/modules/messages/service/parentReply/context";

/** Alur register WA (invited → confirm → antrean bidan), kecuali tanda bahaya. */
export async function tryRegisterFlow(
  ctx: ReplyContext,
  registerExtractor: RegisterExtractor,
): Promise<ParentReplyResult | null> {
  if (!(ctx.phone && ctx.posyanduId && ctx.intent !== "DANGER_SIGN")) {
    return null;
  }
  return handleRegisterFlow(
    {
      phone: ctx.phone,
      posyanduId: ctx.posyanduId,
      now: ctx.now,
      bodyText: ctx.bodyText,
      intent: ctx.intent,
      candidates: ctx.candidates,
      taskId: ctx.task?.id ?? null,
      messageId: ctx.input.messageId ?? null,
      audioBytes: ctx.input.audio?.bytes?.length ?? 0,
      sendReply: ctx.sendReply,
    },
    (t) => registerExtractor.extract(t),
  );
}

/**
 * Tanpa record anak (kandidat kosong, posyandu ter-scope): tanda bahaya
 * diarahkan ke IGD + diaudit untuk bidan; lainnya diarahkan mengisi data.
 */
export async function handleNoChild(
  ctx: ReplyContext,
): Promise<ParentReplyResult | null> {
  if (!(ctx.candidates.length === 0 && ctx.posyanduId)) return null;
  const posyanduId = ctx.posyanduId;
  if (ctx.intent === "DANGER_SIGN") {
    const reply = buildMotherReply("DANGER_SIGN", {
      motherName: ctx.earlyDraft?.motherName ?? null,
      childAlias: "anak Ibu",
      bidanName: findUserByRole(posyanduId, "BIDAN")?.display_name ?? null,
      posyanduName: findPosyandu(posyanduId)?.name ?? null,
    });
    const replied = await ctx.sendReply(
      reply.templateCode,
      reply.text,
      ctx.earlyDraft?.motherName ?? null,
    );
    audit({
      posyandu_id: posyanduId,
      actor_type: "SYSTEM",
      actor_id: null,
      entity_type: "child",
      entity_id: null,
      action: "PARENT_REPLY_RECORDED",
      payload: {
        intent: ctx.intent,
        reply_code: ctx.replyCode,
        new_registration: true,
        phone_last4: ctx.phone?.slice(-4) ?? null,
        message_id: ctx.input.messageId ?? null,
      },
      decision_reason: ctx.bodyText.trim().slice(0, 160) || null,
    });
    return {
      handled: true,
      intent: ctx.intent,
      replyCode: ctx.replyCode,
      replied,
    };
  }
  const rt = buildRegisterRetryText(findPosyandu(posyanduId)?.name ?? null);
  const replied = await ctx.sendReply(
    rt.templateCode,
    rt.text,
    ctx.earlyDraft?.motherName ?? null,
  );
  return {
    handled: true,
    intent: "REGISTER_DATA",
    replyCode: "REGISTER_RETRY",
    replied,
  };
}
