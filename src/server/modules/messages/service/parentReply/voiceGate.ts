// Gerbang voice note + transkripsi: voice note HANYA diproses bila bidan
// sedang meminta data register ke nomor ini (undangan aktif / draf menunggu
// klarifikasi). Di luar itu tidak ditranskrip dan tidak dibalas ke nomor asing.
import { logger } from "@server/infrastructure/logger";
import type { Notifier } from "@server/ports/notifier";
import { getConversation } from "@server/modules/messages/repository/whatsapp";
import { buildVoiceNoInviteText } from "@server/modules/messages/domain/parentBot";
import {
  maskPhone,
  normalizePhone,
} from "@server/modules/children/domain/phone";
import { findPosyandu } from "@server/modules/shared/repository/posyandus";
import { isVoiceNoteWithinLimits } from "@server/modules/messages/domain/voiceNote";
import type { Transcriber } from "@server/ports/transcriber";
import type { ParentReplyResult } from "@server/modules/messages/service/registerFlow";
import type {
  ConvDraft,
  ParentReplyInput,
} from "@server/modules/messages/service/parentReply/context";

export interface EarlyConversation {
  convEarly: ReturnType<typeof getConversation>;
  earlyDraft: ConvDraft | null;
  invitedRecently: boolean;
  registerActive: boolean;
}

/**
 * Gerbang undangan untuk adapter transport: audio hanya boleh diunduh
 * bila nomor ini sedang dalam undangan/draf pendataan aktif (UNIDA-514).
 */
export function hasActiveRegisterInvite(rawPhone: string): boolean {
  return readEarlyConversation(normalizePhone(rawPhone)).registerActive;
}

/** Baca draf sesi awal: status undangan register untuk nomor pengirim. */
export function readEarlyConversation(phone: string | null): EarlyConversation {
  const convEarly = phone ? getConversation(phone) : null;
  let earlyDraft: ConvDraft | null = null;
  if (convEarly?.draft_json) {
    try {
      earlyDraft = JSON.parse(convEarly.draft_json) as ConvDraft;
    } catch {
      earlyDraft = null;
    }
  }
  const invitedRecently = Boolean(
    earlyDraft?.invitedAt &&
    Date.now() - Date.parse(earlyDraft.invitedAt) < 7 * 24 * 3600 * 1000,
  );
  const registerActive = Boolean(
    earlyDraft && (earlyDraft.stage !== "invited" || invitedRecently),
  );
  return { convEarly, earlyDraft, invitedRecently, registerActive };
}

/**
 * Voice note di luar undangan pendataan aktif: log saja; bila nomor dikenal
 * posyandu (pernah ada percakapan) balas sopan lewat undangan pendataan.
 * Nomor yang sama sekali asing tetap senyap.
 */
export async function voiceNoteOutsideInvite(args: {
  notifier: Notifier;
  input: ParentReplyInput;
  phone: string | null;
  now: string;
  early: EarlyConversation;
}): Promise<ParentReplyResult | null> {
  const { notifier, input, phone, now, early } = args;
  if (!input.audio || early.registerActive) return null;
  logger.info(
    `[wa-voice] voice note dari ${maskPhone(phone)} di luar undangan pendataan aktif`,
  );
  let replied = false;
  const knownPosyanduId = early.convEarly?.posyandu_id ?? null;
  if (phone && knownPosyanduId) {
    const msg = buildVoiceNoInviteText(
      findPosyandu(knownPosyanduId)?.name ?? null,
    );
    const res = await notifier.send({
      posyanduId: knownPosyanduId,
      taskId: null,
      recipientType: "PARENT",
      recipientUserId: null,
      recipientPseudonym: early.earlyDraft?.motherName ?? null,
      recipientPhone: phone,
      templateCode: msg.templateCode,
      renderedBody: msg.text,
      idempotencyKey: input.messageId
        ? `wa-reply:${input.messageId}`
        : `wa-voice-noinvite:${phone}:${now.slice(0, 13)}`,
    });
    replied = res.delivered;
  }
  return {
    handled: true,
    intent: "VOICE_IGNORED",
    replyCode: "VOICE_IGNORED",
    replied,
  };
}

/**
 * Transkrip voice note menjadi teks. Bila STT tidak tersedia/gagal, teks
 * tetap kosong dan ditangani blok fallback — tidak pernah mengarang isi pesan.
 */
export async function transcribeVoiceNote(args: {
  transcriber: Transcriber | null;
  input: ParentReplyInput;
  phone: string | null;
  bodyText: string;
}): Promise<string> {
  const { transcriber, input, phone } = args;
  let bodyText = args.bodyText;
  const withinLimits =
    input.audio &&
    !input.audio.oversized &&
    isVoiceNoteWithinLimits({
      seconds: input.audio.seconds,
      fileLength: input.audio.fileLength,
      byteLength: input.audio.bytes?.length,
    });
  if (
    !bodyText.trim() &&
    input.audio?.bytes?.length &&
    transcriber &&
    withinLimits
  ) {
    bodyText =
      (await transcriber
        .transcribe(input.audio.bytes, input.audio.mimeType)
        .catch(() => null)) ?? "";
    logger.info(
      bodyText
        ? `[wa-voice] transkrip voice note dari ${maskPhone(phone)} diterima (${bodyText.length} karakter)`
        : `[wa-voice] voice note dari ${maskPhone(phone)} tidak tertranskrip (STT absen/gagal/kosong)`,
    );
  } else if (!bodyText.trim() && input.audio) {
    logger.info(
      `[wa-voice] voice note dari ${maskPhone(phone)} diterima tanpa audio yang bisa ditranskripsikan`,
    );
  }
  return bodyText;
}
