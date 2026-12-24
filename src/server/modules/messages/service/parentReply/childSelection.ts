// Pemilihan balita untuk ibu dengan >1 anak: balasan angka saat menunggu
// pilihan, binding tugas terakhir untuk konfirmasi/jadwal-ulang/bahaya,
// atau prompt daftar anak bila belum ada pilihan.
import { findLatestTaskByMotherPhone } from "@server/modules/cycles/repository/cycles";
import { buildSelectChildReply } from "@server/modules/messages/domain/parentBot";
import { parentChildDisplayName } from "@server/modules/messages/domain/parentReply";
import {
  getConversation,
  upsertConversation,
} from "@server/modules/messages/repository/whatsapp";
import type { ParentReplyResult } from "@server/modules/messages/service/registerFlow";
import type { ReplyContext } from "@server/modules/messages/service/parentReply/context";

export async function selectChild(
  ctx: ReplyContext,
): Promise<{ child: any } | ParentReplyResult> {
  // Pemilihan balita untuk ibu dengan >1 anak (tanda bahaya dilewati —
  // langsung ditangani untuk balita pertama/tugas terakhir).
  // Pengecualian: konfirmasi/jadwal-ulang/bahaya mengikat ke balita dari
  // tugas terakhir yang di-dispatch ke nomor ini (balasan atas pengingat
  // spesifik itu), bukan menebak urutan abjad.
  let child = ctx.candidates[0];
  const preTask =
    ctx.task ??
    (ctx.phone && ctx.posyanduId
      ? findLatestTaskByMotherPhone(ctx.phone, ctx.posyanduId)
      : null);
  const taskChild = preTask
    ? ctx.candidates.find((c) => c.id === preTask.child_id)
    : null;
  const boundByTask =
    !!taskChild &&
    ["VISIT_OK", "POSYANDU_OK", "RESCHEDULE", "DANGER_SIGN"].includes(
      ctx.intent,
    );
  // Balasan angka saat bot SEDANG menunggu pilihan anak adalah pilihan itu,
  // bukan intent "1"/"2" — state percakapan (child_id null) menang.
  const pickMatch = ctx.bodyText.trim().match(/^(\d{1,2})$/);
  const pickIdx = pickMatch ? Number(pickMatch[1]) - 1 : -1;
  const convBefore = ctx.phone ? getConversation(ctx.phone) : null;
  if (
    convBefore &&
    convBefore.child_id === null &&
    pickIdx >= 0 &&
    pickIdx < ctx.candidates.length
  ) {
    child = ctx.candidates[pickIdx];
  } else if (boundByTask) {
    child = taskChild;
    ctx.task = preTask;
  } else if (ctx.candidates.length > 1 && ctx.intent !== "DANGER_SIGN") {
    const conv = ctx.phone ? getConversation(ctx.phone) : null;
    const selected = conv
      ? ctx.candidates.find((c) => c.id === conv.child_id)
      : null;
    const pick = ctx.bodyText.trim().match(/^(\d{1,2})$/);
    const pickedIdx = pick ? Number(pick[1]) - 1 : -1;
    if (selected) {
      child = selected;
    } else if (pickedIdx >= 0 && pickedIdx < ctx.candidates.length) {
      child = ctx.candidates[pickedIdx];
    } else {
      if (ctx.phone)
        upsertConversation(ctx.phone, ctx.posyanduId, null, ctx.now);
      const prompt = buildSelectChildReply({
        motherName: ctx.candidates[0].mother_name,
        childNames: ctx.candidates.map((c) => parentChildDisplayName(c)),
      });
      const replied = await ctx.sendReply(
        prompt.templateCode,
        prompt.text,
        ctx.candidates[0].mother_name,
      );
      return {
        handled: true,
        intent: "SELECT_CHILD",
        replyCode: "PILIH_ANAK",
        taskId: ctx.task?.id,
        replied,
      };
    }
  }
  if (ctx.phone && ctx.posyanduId)
    upsertConversation(ctx.phone, ctx.posyanduId, child.id, ctx.now);
  return { child };
}
