import { logger } from "@server/infrastructure/logger";
import { findPosyandu } from "@server/modules/shared/repository/posyandus";
import {
  buildRegisterConfirmText,
  buildRegisterRetryText,
} from "@server/modules/messages/domain/parentBot";
import {
  confirmationAnswer,
  confirmDraftPayload,
  inviteDraftPayload,
  missingNewRegisterFields,
  type RegisterDraft,
} from "@server/modules/messages/domain/parentRegister";
import { maskPhone } from "@server/modules/children/domain/phone";
import { replyRegisterIncomplete } from "@server/modules/messages/service/registerFlow/incomplete";
import { submitNewRegistration } from "@server/modules/messages/service/registerFlow/submitNew";
import { submitExistingRegistration } from "@server/modules/messages/service/registerFlow/submitExisting";
import {
  writeDraft,
  type ParentReplyResult,
  type RegisterFlowContext,
} from "@server/modules/messages/service/registerFlow/types";

export async function answerPendingDraft(
  ctx: RegisterFlowContext,
  pending: RegisterDraft,
  pendingIsNewRegistration: boolean,
): Promise<ParentReplyResult> {
  const answer = confirmationAnswer(ctx.bodyText);
  if (answer === "yes") {
    return ctx.candidates.length === 0
      ? submitNewRegistration(ctx, pending)
      : submitExistingRegistration(ctx, pending, pendingIsNewRegistration);
  }
  if (answer === "no") {
    logger.info(
      `[wa-register] ibu ${maskPhone(ctx.phone)} menolak klarifikasi — draf dibatalkan, sesi pendataan tetap aktif untuk kirim ulang`,
    );
    writeDraft(
      ctx.phone,
      ctx.posyanduId,
      inviteDraftPayload(ctx.now, {
        newRegistration: pendingIsNewRegistration,
      }),
      ctx.now,
    );
    const rt = buildRegisterRetryText(
      findPosyandu(ctx.posyanduId)?.name ?? null,
    );
    const replied = await ctx.sendReply(
      rt.templateCode,
      rt.text,
      ctx.candidates[0]?.mother_name ?? pending.motherName ?? null,
    );
    return {
      handled: true,
      intent: "REGISTER_DATA",
      replyCode: "REGISTER_RETRY",
      replied,
    };
  }
  const again = buildRegisterConfirmText(pending);
  const replied = await ctx.sendReply(
    again.templateCode,
    again.text,
    ctx.candidates[0]?.mother_name ?? pending.motherName ?? null,
  );
  return {
    handled: true,
    intent: "REGISTER_DATA",
    replyCode: "REGISTER_CONFIRM",
    replied,
  };
}

export async function startDraftClarification(
  ctx: RegisterFlowContext,
  parsed: RegisterDraft,
): Promise<ParentReplyResult> {
  logger.info(
    `[wa-register] draf baru dari ${maskPhone(ctx.phone)}: fields=${Object.keys(parsed).join(",")} (menunggu klarifikasi ya/salah)`,
  );
  const isNew = ctx.candidates.length === 0;
  if (isNew) {
    const missing = missingNewRegisterFields(parsed);
    if (missing.length > 0)
      return replyRegisterIncomplete(ctx, missing, parsed.motherName ?? null);
  }
  writeDraft(
    ctx.phone,
    ctx.posyanduId,
    confirmDraftPayload(parsed, ctx.now, { newRegistration: isNew }),
    ctx.now,
  );
  const conf = buildRegisterConfirmText(parsed);
  const replied = await ctx.sendReply(
    conf.templateCode,
    conf.text,
    ctx.candidates[0]?.mother_name ?? parsed.motherName ?? null,
  );
  return {
    handled: true,
    intent: "REGISTER_DATA",
    replyCode: "REGISTER_CONFIRM",
    replied,
  };
}
