// Resolusi balita dari nomor pengirim + dedupe pesan masuk.
// Task binding wajib cocok nomor ibu terdaftar; nomor ambigu = fail-closed.
import {
  getChild,
  listChildrenByMotherPhone,
} from "@server/modules/children/repository/children";
import { getTask } from "@server/modules/cycles/repository/cycles";
import {
  resolvePhoneCandidates,
  taskChildBelongsToPhone,
} from "@server/modules/messages/domain/parentReply";
import { tryInsertInbound } from "@server/modules/messages/repository/whatsapp";
import { findPosyandu } from "@server/modules/shared/repository/posyandus";
import type { ParentReplyResult } from "@server/modules/messages/service/registerFlow";
import type {
  ConvDraft,
  ReplyContext,
} from "@server/modules/messages/service/parentReply/context";

export interface ResolvedIdentity {
  task: any;
  candidates: any[];
  identityAmbiguous: boolean;
  posyanduId: string | null;
  newRegActive: boolean;
  newRegSubmitted: boolean;
}

export function resolveIdentity({
  input,
  phone,
  convEarly,
  earlyDraft,
  invitedRecently,
}: {
  input: ReplyContext["input"];
  phone: string | null;
  convEarly: { posyandu_id?: string | null } | null;
  earlyDraft: ConvDraft | null;
  invitedRecently: boolean;
}): ResolvedIdentity {
  let task: any = null;
  let candidates: any[] = [];
  let identityAmbiguous = false;
  const resolvedPosyanduId = input.posyanduId ?? convEarly?.posyandu_id ?? null;
  if (input.taskId && input.posyanduId) {
    const t = getTask(input.taskId, input.posyanduId);
    const byTask = t ? getChild(t.child_id, input.posyanduId) : null;
    // Guard anti-bocor: binding tugas hanya berlaku bila nomor pengirim
    // adalah nomor ibu terdaftar pada balita tugas itu. Nomor taskId yang
    // dipasok pemanggil tidak pernah cukup untuk membuka data anak lain.
    if (byTask && taskChildBelongsToPhone(byTask, phone)) {
      task = t;
      const resolved = resolvePhoneCandidates({
        posyanduId: input.posyanduId,
        byPhone: [byTask],
      });
      candidates = resolved.candidates;
      if (candidates.length === 0) task = null;
      if (phone && candidates.length > 0) {
        // Nomor yang sama terdaftar ke >1 ibu tetap ambigu meski task cocok:
        // kepemilikan nomor tidak cukup membuktikan ibu di balik nomor itu.
        const byPhone = resolvePhoneCandidates({
          posyanduId: input.posyanduId,
          byPhone: listChildrenByMotherPhone(phone),
        });
        if (byPhone.ambiguous) {
          identityAmbiguous = true;
          candidates = byPhone.candidates;
          task = null;
        }
      }
    }
  }
  if (candidates.length === 0 && phone) {
    // Tanpa scope workspace (transport WA asli): kandidat dari posyandu
    // demo diabaikan — nomor yang ditanam sesi demo tidak boleh membajak
    // atau mengambigukan balasan ibu asli (UNIDA-495).
    const byPhone = listChildrenByMotherPhone(phone).filter(
      (c) =>
        resolvedPosyanduId !== null ||
        findPosyandu(c.posyandu_id)?.kind !== "demo",
    );
    const resolved = resolvePhoneCandidates({
      posyanduId: resolvedPosyanduId,
      byPhone,
    });
    candidates = resolved.candidates;
    identityAmbiguous = resolved.ambiguous;
  }
  // Nomor belum terdaftar tapi bidan sedang mengundangnya untuk pendaftaran
  // baru: posyandu diambil dari sesi undangan (wa_conversations), bukan tebakan.
  // Bila kandidat lintas posyandu tanpa scope, jangan menebak posyandu pertama.
  const posyanduId: string | null =
    resolvedPosyanduId ??
    (candidates.length > 0 &&
    new Set(candidates.map((c) => c.posyandu_id)).size === 1
      ? candidates[0].posyandu_id
      : null);
  const newRegDraft = earlyDraft?.newRegistration ? earlyDraft : null;
  const newRegActive = Boolean(
    newRegDraft && (newRegDraft.stage === "confirm" || invitedRecently),
  );
  const newRegSubmitted = Boolean(
    newRegDraft && newRegDraft.stage === "submitted",
  );
  return {
    task,
    candidates,
    identityAmbiguous,
    posyanduId,
    newRegActive,
    newRegSubmitted,
  };
}

export function dedupeInbound(ctx: ReplyContext): ParentReplyResult | null {
  if (ctx.input.messageId && ctx.phone && ctx.posyanduId) {
    const inserted = tryInsertInbound({
      messageId: ctx.input.messageId,
      posyanduId: ctx.posyanduId,
      phone: ctx.phone,
      body: ctx.bodyText,
      taskId: ctx.task?.id ?? null,
      intent: ctx.intent,
      createdAt: ctx.now,
    });
    if (!inserted)
      return {
        handled: true,
        duplicate: true,
        intent: ctx.intent,
        replyCode: ctx.replyCode,
        taskId: ctx.task?.id,
      };
  }
  return null;
}
