import { getConversation } from "@server/modules/messages/repository/whatsapp";
import {
  hasEnoughRegisterData,
  sanitizeRegisterDraft,
  type RegisterDraft,
} from "@server/modules/messages/domain/parentRegister";
import {
  answerPendingDraft,
  startDraftClarification,
} from "@server/modules/messages/service/registerFlow/draftAnswer";
import type {
  ParentReplyResult,
  RegisterFlowContext,
} from "@server/modules/messages/service/registerFlow/types";

export type {
  ParentReplyResult,
  RegisterFlowContext,
} from "@server/modules/messages/service/registerFlow/types";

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
