// Gerbang awal percakapan: nomor tak dikenal, identitas ambigu, limit tanya-data, voice fallback.
import { logger } from "@server/infrastructure/logger";
import { audit } from "@server/modules/shared/repository/audit";
import {
  countInboundIntentsSince,
  tryInsertInbound,
} from "@server/modules/messages/repository/whatsapp";
import {
  isParentPullIntent,
  PARENT_PULL_INTENTS,
  PARENT_PULL_LIMIT,
  pullWindowSince,
} from "@server/modules/messages/domain/parentReply";
import {
  buildIdentityAmbiguousReply,
  buildMotherReply,
  buildNotRegisteredReply,
  buildPullLimitReply,
  buildVoiceFallbackText,
} from "@server/modules/messages/domain/parentBot";
import { findPosyandu } from "@server/modules/shared/repository/posyandus";
import { maskPhone } from "@server/modules/children/domain/phone";
import { findUserByRole } from "@server/modules/users/repository/users";
import type { ParentReplyResult } from "@server/modules/messages/service/registerFlow";
import { uuid } from "@server/infrastructure/db";
import type { ReplyContext } from "@server/modules/messages/service/parentReply/context";

export async function handleUnknownNumber(
  ctx: ReplyContext,
): Promise<ParentReplyResult | null> {
  if (ctx.candidates.length === 0 && !ctx.newRegActive) {
    if (ctx.newRegSubmitted) {
      // Invariant: pendaftaran "submitted" menunggu bidan — pesan susulan tidak membuka klarifikasi ulang.
      logger.info(
        `[wa-register] pesan susulan dari ${maskPhone(ctx.phone)} diabaikan — pendaftaran baru sudah terkirim ke bidan`,
      );
      return {
        handled: true,
        intent: ctx.intent,
        replyCode: ctx.replyCode,
        replied: false,
      };
    }
    let replied = false;
    if (ctx.phone && ctx.posyanduId) {
      const msg = buildNotRegisteredReply(
        findPosyandu(ctx.posyanduId)?.name ?? null,
      );
      replied = await ctx.sendReply(msg.templateCode, msg.text, null);
    }
    return {
      handled: false,
      intent: ctx.intent,
      replyCode: ctx.replyCode,
      replied,
    };
  }
  return null;
}

export async function handleAmbiguousIdentity(
  ctx: ReplyContext,
): Promise<ParentReplyResult | null> {
  // Fail-closed identitas: satu nomor terikat ke >1 ibu/posyandu tanpa scope
  // yang jelas. Tidak ada nama/data anak yang boleh ditampilkan; tanda
  // bahaya tetap diarahkan generik ke IGD tanpa mengikat rujukan ke anak.
  if (ctx.identityAmbiguous && ctx.candidates.length > 0) {
    const posyanduName = ctx.posyanduId
      ? (findPosyandu(ctx.posyanduId)?.name ?? null)
      : null;
    let replied = false;
    if (ctx.intent === "DANGER_SIGN") {
      const reply = buildMotherReply("DANGER_SIGN", {
        motherName: null,
        childAlias: "anak Ibu",
        bidanName: ctx.posyanduId
          ? (findUserByRole(ctx.posyanduId, "BIDAN")?.display_name ?? null)
          : null,
        posyanduName,
      });
      if (ctx.posyanduId)
        replied = await ctx.sendReply(reply.templateCode, reply.text, null);
    } else if (ctx.posyanduId) {
      const msg = buildIdentityAmbiguousReply(posyanduName);
      replied = await ctx.sendReply(msg.templateCode, msg.text, null);
    }
    if (ctx.posyanduId) {
      audit({
        posyandu_id: ctx.posyanduId,
        actor_type: "SYSTEM",
        actor_id: null,
        entity_type: "child",
        entity_id: null,
        action: "PARENT_REPLY_RECORDED",
        payload: {
          intent: ctx.intent,
          reply_code: "IDENTITY_AMBIGUOUS",
          reason: "ambiguous_phone_identity",
          phone_last4: ctx.phone?.slice(-4) ?? null,
          message_id: ctx.input.messageId ?? null,
        },
        decision_reason: null,
      });
    }
    logger.info(
      `[wa-identity] nomor ${maskPhone(ctx.phone)} ambigu — data tidak ditampilkan`,
    );
    return {
      handled: true,
      intent: ctx.intent,
      replyCode: "IDENTITY_AMBIGUOUS",
      replied,
    };
  }
  return null;
}

export async function enforcePullLimit(
  ctx: ReplyContext,
): Promise<ParentReplyResult | null> {
  // Limit tanya-data per nomor (rolling 24 jam): 3 pertanyaan dijawab,
  // pertanyaan ke-4 dibalas stop sekali, berikutnya diam (tetap tercatat
  // di wa_inbound + audit). Intent operasional & tanda bahaya bypass.
  if (ctx.phone && ctx.posyanduId && isParentPullIntent(ctx.intent)) {
    if (!ctx.input.messageId) {
      tryInsertInbound({
        messageId: `local:${uuid()}`,
        posyanduId: ctx.posyanduId,
        phone: ctx.phone,
        body: ctx.bodyText,
        taskId: ctx.task?.id ?? null,
        intent: ctx.intent,
        createdAt: ctx.now,
      });
    }
    const pullCount = countInboundIntentsSince({
      phone: ctx.phone,
      posyanduId: ctx.posyanduId,
      sinceIso: pullWindowSince(ctx.now),
      intents: PARENT_PULL_INTENTS,
    });
    if (pullCount > PARENT_PULL_LIMIT) {
      let replied = false;
      if (pullCount === PARENT_PULL_LIMIT + 1) {
        const msg = buildPullLimitReply({
          motherName: ctx.candidates[0]?.mother_name ?? null,
          posyanduName: findPosyandu(ctx.posyanduId)?.name ?? null,
        });
        replied = await ctx.sendReply(
          msg.templateCode,
          msg.text,
          ctx.candidates[0]?.mother_name ?? null,
        );
      }
      audit({
        posyandu_id: ctx.posyanduId,
        actor_type: "SYSTEM",
        actor_id: null,
        entity_type: "visit_task",
        entity_id: ctx.task?.id ?? ctx.candidates[0]?.id ?? null,
        action: "PARENT_REPLY_RECORDED",
        payload: {
          intent: ctx.intent,
          reply_code: "LIMIT",
          reason: "pull_question_limit",
          pull_count: pullCount,
          pull_limit: PARENT_PULL_LIMIT,
          phone_last4: ctx.phone.slice(-4),
          message_id: ctx.input.messageId ?? null,
        },
        decision_reason: null,
      });
      logger.info(
        `[wa-limit] pertanyaan data ke-${pullCount} dari ${maskPhone(ctx.phone)} ${
          pullCount === PARENT_PULL_LIMIT + 1
            ? "dibalas penanda batas"
            : "diabaikan (sudah di atas batas)"
        }`,
      );
      return {
        handled: true,
        intent: ctx.intent,
        replyCode: "LIMIT",
        taskId: ctx.task?.id,
        replied,
      };
    }
  }
  return null;
}

export async function voiceFallbackReply(
  ctx: ReplyContext,
): Promise<ParentReplyResult | null> {
  // Voice note yang tidak tertranskripsikan (STT absen/gagal): minta diketik, jangan pura-pura paham.
  if (ctx.input.audio && !ctx.bodyText.trim()) {
    logger.info(
      `[wa-voice] membalas fallback ketik ke ${maskPhone(ctx.phone)}`,
    );
    const fb = buildVoiceFallbackText();
    const replied = await ctx.sendReply(
      fb.templateCode,
      fb.text,
      ctx.candidates[0]?.mother_name ?? ctx.earlyDraft?.motherName ?? null,
    );
    return {
      handled: true,
      intent: "VOICE_FALLBACK",
      replyCode: "VOICE_FALLBACK",
      replied,
    };
  }
  return null;
}
