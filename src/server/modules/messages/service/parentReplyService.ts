// Otak bot WhatsApp ibu: satu pintu untuk semua balasan masuk
// (Baileys onInbound / endpoint demo). Fase-fase alur ada di parentReply/:
// voiceGate (gerbang voice note) → identity (resolusi balita+dedupe) →
// guards (tak dikenal/ambigu/limit) → registerPhase → childSelection →
// effects → answer. Dipisah dari WorkflowService agar alur web
// (approve/dispatch/rujukan) dan alur percakapan ibu bisa berubah sendiri.
import { nowIso } from "@server/infrastructure/db";
import type { Notifier } from "@server/ports/notifier";
import { classifyParentReply } from "@server/modules/messages/domain/parentReply";
import { normalizePhone } from "@server/modules/children/domain/phone";
import type { RegisterExtractor } from "@server/ports/registerExtractor";
import type { Transcriber } from "@server/ports/transcriber";
import type { ParentReplyResult } from "@server/modules/messages/service/registerFlow";
import {
  makeSendReply,
  type ParentReplyInput,
  type ReplyContext,
} from "@server/modules/messages/service/parentReply/context";
import {
  readEarlyConversation,
  transcribeVoiceNote,
  voiceNoteOutsideInvite,
} from "@server/modules/messages/service/parentReply/voiceGate";
import {
  dedupeInbound,
  resolveIdentity,
} from "@server/modules/messages/service/parentReply/identity";
import {
  enforcePullLimit,
  handleAmbiguousIdentity,
  handleUnknownNumber,
  voiceFallbackReply,
} from "@server/modules/messages/service/parentReply/guards";
import {
  handleNoChild,
  tryRegisterFlow,
} from "@server/modules/messages/service/parentReply/registerPhase";
import { selectChild } from "@server/modules/messages/service/parentReply/childSelection";
import { applyIntentEffects } from "@server/modules/messages/service/parentReply/effects";
import { buildAndSendAnswer } from "@server/modules/messages/service/parentReply/answer";

export class ParentReplyService {
  constructor(
    private readonly notifier: Notifier,
    private readonly transcriber: Transcriber | null,
    private readonly registerExtractor: RegisterExtractor,
  ) {}

  /**
   * Jembatan balasan ibu via WhatsApp sekaligus otak botnya. Ibu tidak
   * membuka web; identitasnya nomor HP. Urutan penanganan didokumentasikan
   * per fase di folder parentReply/ (klasifikasi → dedupe → resolusi →
   * limit → register → efek → jawaban bot dari data DB yang wajar).
   * Bot tidak memberi nasihat klinis dan tidak pernah menampilkan alias BAL-xxx.
   */
  async handle(input: ParentReplyInput): Promise<ParentReplyResult> {
    const phone = normalizePhone(input.fromPhone);
    const now = nowIso();
    const early = readEarlyConversation(phone);
    const voiceIgnored = await voiceNoteOutsideInvite({
      notifier: this.notifier,
      input,
      phone,
      now,
      early,
    });
    if (voiceIgnored) return voiceIgnored;
    const bodyText = await transcribeVoiceNote({
      transcriber: this.transcriber,
      input,
      phone,
      bodyText: input.body ?? "",
    });
    const { intent, replyCode } = classifyParentReply(bodyText);
    const resolved = resolveIdentity({
      input,
      phone,
      convEarly: early.convEarly,
      earlyDraft: early.earlyDraft,
      invitedRecently: early.invitedRecently,
    });
    const ctx: ReplyContext = {
      input,
      phone,
      now,
      bodyText,
      intent,
      replyCode,
      earlyDraft: early.earlyDraft,
      candidates: resolved.candidates,
      task: resolved.task,
      identityAmbiguous: resolved.identityAmbiguous,
      posyanduId: resolved.posyanduId,
      newRegActive: resolved.newRegActive,
      newRegSubmitted: resolved.newRegSubmitted,
      sendReply: () => Promise.resolve(false),
    };
    ctx.sendReply = makeSendReply(ctx, this.notifier);

    const duplicate = dedupeInbound(ctx);
    if (duplicate) return duplicate;
    const unknown = await handleUnknownNumber(ctx);
    if (unknown) return unknown;
    const ambiguous = await handleAmbiguousIdentity(ctx);
    if (ambiguous) return ambiguous;
    const limited = await enforcePullLimit(ctx);
    if (limited) return limited;
    const voiceFallback = await voiceFallbackReply(ctx);
    if (voiceFallback) return voiceFallback;
    const registerResult = await tryRegisterFlow(ctx, this.registerExtractor);
    if (registerResult) return registerResult;
    const noChild = await handleNoChild(ctx);
    if (noChild) return noChild;

    const selected = await selectChild(ctx);
    if ("handled" in selected) return selected;
    applyIntentEffects(ctx, selected.child);
    return buildAndSendAnswer(ctx, selected.child);
  }

  /** Pintasan untuk callback masuk Baileys (resolusi balita dari nomor pengirim). */
  async handleByPhone(
    fromPhone: string,
    body: string,
    messageId?: string | null,
    audio?: { bytes: Uint8Array; mimeType?: string } | null,
  ) {
    return this.handle({
      fromPhone,
      body,
      messageId: messageId ?? null,
      audio: audio ?? null,
    });
  }
}
