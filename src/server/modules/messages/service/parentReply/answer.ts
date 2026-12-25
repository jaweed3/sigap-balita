// Jawaban bot dari data nyata posyandu + audit. Balasan terima-kasih
// "diteruskan" hanya sekali per nomor (pesan berikutnya tetap tercatat).
import { logger } from "@server/infrastructure/logger";
import { audit } from "@server/modules/shared/repository/audit";
import {
  listImmunizationsByChild,
  listMeasurementsByChild,
} from "@server/modules/children/repository/children";
import { hasSentTemplateTo } from "@server/modules/messages/repository/messages";
import {
  getConversation,
  markForwardGreeted,
} from "@server/modules/messages/repository/whatsapp";
import { buildMotherReply } from "@server/modules/messages/domain/parentBot";
import { maskPhone } from "@server/modules/children/domain/phone";
import { findPosyandu } from "@server/modules/shared/repository/posyandus";
import {
  findUserById,
  findUserByRole,
} from "@server/modules/users/repository/users";
import type { ParentReplyResult } from "@server/modules/messages/service/registerFlow";
import type { ReplyContext } from "@server/modules/messages/service/parentReply/context";

export async function buildAndSendAnswer(
  ctx: ReplyContext,
  child: any,
): Promise<ParentReplyResult> {
  // Jawaban bot dari data nyata posyandu.
  const posyandu = ctx.posyanduId ? findPosyandu(ctx.posyanduId) : null;
  let scheduleLabel: string | null = null;
  try {
    const cfg = JSON.parse(posyandu?.scan_config ?? "{}");
    if (
      typeof cfg.posyandu_schedule === "string" &&
      cfg.posyandu_schedule.trim()
    )
      scheduleLabel = cfg.posyandu_schedule;
  } catch {
    /* konfigurasi tidak valid → fallback generik */
  }
  const measurements = listMeasurementsByChild(child.id);
  const latestMeasurement = measurements[0];
  const previousMeasurement = measurements[1];
  const reply = buildMotherReply(ctx.intent, {
    motherName: child.mother_name,
    childName: child.child_name ?? null,
    childAlias: child.child_alias,
    dateOfBirth: child.date_of_birth ?? null,
    todayIso: ctx.now.slice(0, 10),
    kaderName: ctx.task?.assigned_kader_id
      ? (findUserById(ctx.task.assigned_kader_id)?.display_name ?? null)
      : null,
    bidanName: ctx.posyanduId
      ? (findUserByRole(ctx.posyanduId, "BIDAN")?.display_name ?? null)
      : null,
    posyanduName: posyandu?.name ?? null,
    scheduleLabel,
    latestWeightKg: latestMeasurement?.weight_kg ?? null,
    latestMeasuredDate: latestMeasurement?.measured_date ?? null,
    latestHeightCm: latestMeasurement?.height_cm ?? null,
    previousWeightKg: previousMeasurement?.weight_kg ?? null,
    previousMeasuredDate: previousMeasurement?.measured_date ?? null,
    measuredThisMonth: latestMeasurement
      ? (latestMeasurement.period_label ||
          latestMeasurement.measured_date.slice(0, 7)) === ctx.now.slice(0, 7)
      : false,
    immunizations: listImmunizationsByChild(child.id),
  });
  // Balasan "terima kasih, pesan diteruskan" hanya SEKALI per nomor — pesan
  // berikutnya tetap tercatat/audit untuk bidan, tapi bot tidak membalas lagi.
  let replied = false;
  let repliedTemplate: string | null = reply.templateCode;
  let forwardedThanksSkipped = false;
  if (ctx.intent === "UNKNOWN" && ctx.phone && ctx.posyanduId) {
    const convNow = getConversation(ctx.phone);
    const alreadyGreeted =
      Boolean(convNow?.forward_greeted_at) ||
      (child.mother_name
        ? hasSentTemplateTo(
            ctx.posyanduId,
            "PARENT_REPLY_FORWARDED",
            child.mother_name,
          )
        : false);
    if (alreadyGreeted) {
      forwardedThanksSkipped = true;
      repliedTemplate = null;
      logger.info(
        `[wa] balasan terima-kasih dilewati untuk ${maskPhone(ctx.phone)} (sudah pernah) — pesan tetap tercatat`,
      );
    } else {
      replied = await ctx.sendReply(
        reply.templateCode,
        reply.text,
        child.mother_name,
      );
      markForwardGreeted(ctx.phone, ctx.posyanduId, ctx.now);
    }
  } else {
    replied = await ctx.sendReply(
      reply.templateCode,
      reply.text,
      child.mother_name,
    );
  }

  audit({
    posyandu_id: ctx.posyanduId as string,
    actor_type: "SYSTEM",
    actor_id: null,
    entity_type: "visit_task",
    entity_id: ctx.task?.id ?? child.id,
    action: "PARENT_REPLY_RECORDED",
    payload: {
      intent: ctx.intent,
      reply_code: ctx.replyCode,
      via: ctx.input.taskId ? "endpoint" : "baileys",
      message_id: ctx.input.messageId ?? null,
      replied_template: repliedTemplate,
      ...(forwardedThanksSkipped ? { forwarded_thanks_skipped: true } : {}),
    },
    decision_reason:
      ctx.intent === "DANGER_SIGN" || ctx.intent === "RESCHEDULE"
        ? ctx.bodyText.trim().slice(0, 160)
        : null,
  });
  return {
    handled: true,
    intent: ctx.intent,
    replyCode: ctx.replyCode,
    taskId: ctx.task?.id,
    replied,
  };
}
