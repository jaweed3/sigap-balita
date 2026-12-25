import { logger } from "@server/infrastructure/logger";
import { setChildPendingRegister } from "@server/modules/children/repository/children";
import { audit } from "@server/modules/shared/repository/audit";
import { upsertConversation } from "@server/modules/messages/repository/whatsapp";
import {
  buildRegisterMismatchText,
  buildRegisterThanksText,
} from "@server/modules/messages/domain/parentBot";
import {
  inviteDraftPayload,
  type RegisterDraft,
} from "@server/modules/messages/domain/parentRegister";
import { maskPhone } from "@server/modules/children/domain/phone";
import {
  writeDraft,
  type ParentReplyResult,
  type RegisterFlowContext,
} from "@server/modules/messages/service/registerFlow/types";

export async function submitExistingRegistration(
  ctx: RegisterFlowContext,
  pending: RegisterDraft,
  pendingIsNewRegistration: boolean,
): Promise<ParentReplyResult> {
  const wantedName = pending.childName?.trim().toLowerCase();
  const firstWanted = wantedName?.split(/\s+/)[0];
  const target =
    (wantedName
      ? ctx.candidates.find(
          (c) => (c.child_name ?? "").trim().toLowerCase() === wantedName,
        )
      : undefined) ??
    (firstWanted
      ? ctx.candidates.find(
          (c) =>
            (c.child_name ?? "").trim().toLowerCase().split(/\s+/)[0] ===
            firstWanted,
        )
      : undefined) ??
    (ctx.candidates.length === 1 ? ctx.candidates[0] : null);
  if (!target) {
    writeDraft(
      ctx.phone,
      ctx.posyanduId,
      inviteDraftPayload(ctx.now, {
        newRegistration: pendingIsNewRegistration,
      }),
      ctx.now,
    );
    logger.info(
      `[wa-register] nama anak draf tidak cocok dengan catatan untuk ${maskPhone(ctx.phone)}`,
    );
    const mm = buildRegisterMismatchText();
    const replied = await ctx.sendReply(
      mm.templateCode,
      mm.text,
      ctx.candidates[0]?.mother_name ?? pending.motherName ?? null,
    );
    return {
      handled: true,
      intent: "REGISTER_DATA",
      replyCode: "REGISTER_MISMATCH",
      replied,
    };
  }
  const fields = {
    ...(pending.motherName ? { mother_name: pending.motherName } : {}),
    ...(pending.childName ? { child_name: pending.childName } : {}),
    ...(pending.dateOfBirth ? { date_of_birth: pending.dateOfBirth } : {}),
    ...(pending.sex ? { sex: pending.sex } : {}),
    ...(pending.rtRw ? { rt_rw: pending.rtRw } : {}),
  };
  const viaWa = ctx.audioBytes ? ("voice" as const) : ("text" as const);
  writeDraft(ctx.phone, ctx.posyanduId, null, ctx.now);
  setChildPendingRegister(
    target.id,
    JSON.stringify({ fields, via: viaWa, submittedAt: ctx.now }),
    ctx.now,
  );
  logger.info(
    `[wa-register] data masuk antrean verifikasi bidan child=${target.id.slice(0, 8)} fields=${Object.keys(fields).join(",")} via=${viaWa}`,
  );
  upsertConversation(ctx.phone, ctx.posyanduId, target.id, ctx.now);
  audit({
    posyandu_id: ctx.posyanduId,
    actor_type: "SYSTEM",
    actor_id: null,
    entity_type: "child",
    entity_id: target.id,
    action: "PARENT_REGISTER_SUBMITTED",
    payload: {
      fields: Object.keys(fields),
      via: viaWa === "voice" ? "voice-transcript" : "text",
      message_id: ctx.messageId ?? null,
    },
  });
  const th = buildRegisterThanksText(target.child_name ?? pending.childName);
  const replied = await ctx.sendReply(
    th.templateCode,
    th.text,
    target.mother_name ?? null,
  );
  return {
    handled: true,
    intent: "REGISTER_CONFIRMED",
    replyCode: "REGISTER_CONFIRMED",
    taskId: ctx.taskId ?? undefined,
    replied,
  };
}
