import {
  getConversation,
  setConversationDraft,
  upsertConversation,
} from "../repositories/whatsapp";
import { logger } from "../infrastructure/logger";
import { setChildPendingRegister } from "../repositories/children";
import { findPosyandu } from "../repositories/posyandus";
import { audit } from "../repositories/audit";
import {
  buildRegisterConfirmText,
  buildRegisterIncompleteText,
  buildRegisterMismatchText,
  buildRegisterRetryText,
  buildRegisterThanksText,
} from "../domain/parentBot";
import {
  confirmationAnswer,
  confirmDraftPayload,
  hasEnoughRegisterData,
  inviteDraftPayload,
  missingNewRegisterFields,
  sanitizeRegisterDraft,
  submittedNewRegistrationPayload,
  type NewRegisterField,
  type RegisterDraft,
} from "../domain/parentRegister";
import { maskPhone } from "../domain/phone";

export interface ParentReplyResult {
  handled: boolean;
  intent?: string;
  replyCode?: string;
  taskId?: string;
  duplicate?: boolean;
  replied?: boolean;
}

type RegisterSendReply = (
  templateCode: string,
  text: string,
  recipientPseudonym: string | null,
) => Promise<boolean>;

interface RegisterCandidate {
  id: string;
  child_name?: string | null;
  mother_name?: string | null;
}

export interface RegisterFlowContext {
  phone: string;
  posyanduId: string;
  now: string;
  bodyText: string;
  intent: string;
  candidates: RegisterCandidate[];
  taskId?: string | null;
  messageId?: string | null;
  audioBytes?: number;
  sendReply: RegisterSendReply;
}

const NEW_REGISTER_LABELS: Record<NewRegisterField, string> = {
  motherName: "nama ibu",
  childName: "nama anak",
  dateOfBirth: "tanggal lahir anak",
  sex: "jenis kelamin anak",
  rtRw: "RT/RW",
};

/** Tulis draft_json sesi register dalam satu bentuk (payload dari domain). */
function writeDraft(
  phone: string,
  posyanduId: string,
  payload: object | null,
  now: string,
): void {
  setConversationDraft(
    phone,
    posyanduId,
    payload ? JSON.stringify(payload) : null,
    now,
  );
}

async function replyRegisterIncomplete(
  ctx: RegisterFlowContext,
  missing: NewRegisterField[],
  motherName: string | null,
): Promise<ParentReplyResult> {
  writeDraft(
    ctx.phone,
    ctx.posyanduId,
    inviteDraftPayload(ctx.now, { newRegistration: true }),
    ctx.now,
  );
  const inc = buildRegisterIncompleteText(
    missing.map((f) => NEW_REGISTER_LABELS[f]),
  );
  const replied = await ctx.sendReply(inc.templateCode, inc.text, motherName);
  return {
    handled: true,
    intent: "REGISTER_DATA",
    replyCode: "REGISTER_INCOMPLETE",
    replied,
  };
}

async function submitNewRegistration(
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

async function submitExistingRegistration(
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

async function answerPendingDraft(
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

async function startDraftClarification(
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

/**
 * Alur register WA sebagai state machine atas draft_json sesi:
 * invited → (data cukup) confirm → ya = submitted/pending-bidan, tidak = invited.
 * Mengembalikan null bila pesan ini bukan giliran alur register.
 * Invariant: bot tidak pernah menulis record anak — tahap akhir selalu
 * antrean keputusan bidan ("submitted" sesi / pending_register anak).
 */
export async function handleRegisterFlow(
  ctx: RegisterFlowContext,
  extract: (text: string) => Promise<RegisterDraft>,
): Promise<ParentReplyResult | null> {
  const convNow = getConversation(ctx.phone);
  let pending: RegisterDraft | null = null;
  let pendingIsNewRegistration = false;
  if (convNow?.draft_json) {
    try {
      const raw = JSON.parse(convNow.draft_json) as RegisterDraft & {
        stage?: string;
        newRegistration?: boolean;
      };
      pendingIsNewRegistration = raw.newRegistration === true;
      const cleaned = sanitizeRegisterDraft(raw);
      // Invariant tahap: hanya "confirm" yang menunggu jawaban ibu. "invited"
      // (termasuk yang membawa motherName dari undangan) bukan draf — isinya
      // bukan data dari ibu dan tidak boleh masuk klarifikasi.
      if (
        raw.stage === "confirm" &&
        (cleaned.motherName ||
          cleaned.childName ||
          cleaned.dateOfBirth ||
          cleaned.ageText ||
          cleaned.sex ||
          cleaned.rtRw)
      )
        pending = cleaned;
    } catch {
      pending = null;
    }
  }
  if (pending)
    return answerPendingDraft(ctx, pending, pendingIsNewRegistration);

  const parsed = await extract(ctx.bodyText);
  if (ctx.intent === "UNKNOWN" && hasEnoughRegisterData(parsed)) {
    return startDraftClarification(ctx, parsed);
  }
  return null;
}
