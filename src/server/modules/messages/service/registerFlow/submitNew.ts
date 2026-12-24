import { logger } from "@server/infrastructure/logger";
import { audit } from "@server/modules/shared/repository/audit";
import { buildRegisterThanksText } from "@server/modules/messages/domain/parentBot";
import {
  missingNewRegisterFields,
  submittedNewRegistrationPayload,
  type RegisterDraft,
} from "@server/modules/messages/domain/parentRegister";
import { replyRegisterIncomplete } from "@server/modules/messages/service/registerFlow/incomplete";
import {
  writeDraft,
  type ParentReplyResult,
  type RegisterFlowContext,
} from "@server/modules/messages/service/registerFlow/types";

export async function submitNewRegistration(
  ctx: RegisterFlowContext,
  pending: RegisterDraft,
): Promise<ParentReplyResult> {
  const missing = missingNewRegisterFields(pending);
  if (missing.length > 0)
    return replyRegisterIncomplete(ctx, missing, pending.motherName ?? null);
  const viaWa = ctx.audioBytes ? ("voice" as const) : ("text" as const);
  writeDraft(
    ctx.phone,
    ctx.posyanduId,
    submittedNewRegistrationPayload(pending, ctx.now, viaWa),
    ctx.now,
  );
  logger.info(
    `[wa-register] pendaftaran baru terkonfirmasi, menunggu bidan membuka form: fields=${Object.keys(pending).join(",")} via=${viaWa}`,
  );
  audit({
    posyandu_id: ctx.posyanduId,
    actor_type: "SYSTEM",
    actor_id: null,
    entity_type: "child",
    entity_id: null,
    action: "PARENT_REGISTER_SUBMITTED",
    payload: {
      fields: Object.keys(pending),
      via: viaWa === "voice" ? "voice-transcript" : "text",
      new_registration: true,
      phone_last4: ctx.phone.slice(-4),
      message_id: ctx.messageId ?? null,
    },
  });
  const th = buildRegisterThanksText(pending.childName);
  const replied = await ctx.sendReply(
    th.templateCode,
    th.text,
    pending.motherName ?? null,
  );
  return {
    handled: true,
    intent: "REGISTER_CONFIRMED",
    replyCode: "REGISTER_CONFIRMED",
    taskId: ctx.taskId ?? undefined,
    replied,
  };
}
