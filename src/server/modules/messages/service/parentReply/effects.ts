// Efek domain dari intent ibu: catat balasan di pesan pengingat,
// jadwal ulang, atau eskalasi tanda bahaya + kandidat rujukan.
import { uuid } from "@server/infrastructure/db";
import {
  findLatestTaskByChild,
  findLatestTaskByMotherPhone,
  insertReferral,
  latestCycle,
  updateTaskStatus,
} from "@server/modules/cycles/repository/cycles";
import { recordMessageReply } from "@server/modules/messages/repository/messages";
import type { ReplyContext } from "@server/modules/messages/service/parentReply/context";

export function applyIntentEffects(ctx: ReplyContext, child: any): void {
  if (!ctx.task && ctx.phone && ctx.posyanduId) {
    ctx.task =
      findLatestTaskByChild(child.id, ctx.posyanduId) ??
      findLatestTaskByMotherPhone(ctx.phone, ctx.posyanduId);
  }

  if (ctx.task)
    recordMessageReply(ctx.task.id, ctx.replyCode, ctx.now, ctx.bodyText);

  if (ctx.intent === "RESCHEDULE" && ctx.task) {
    updateTaskStatus(ctx.task.id, "RESCHEDULED", { completed_at: ctx.now });
  } else if (ctx.intent === "DANGER_SIGN" && ctx.posyanduId) {
    if (ctx.task)
      updateTaskStatus(ctx.task.id, "ESCALATED", { completed_at: ctx.now });
    insertReferral({
      id: uuid(),
      posyandu_id: ctx.posyanduId,
      cycle_id: ctx.task?.cycle_id ?? latestCycle(ctx.posyanduId)?.id ?? null,
      child_id: child.id,
      source_task_id: ctx.task?.id ?? null,
      reason: `Tanda bahaya dilaporkan ibu via WhatsApp: ${ctx.bodyText.trim().slice(0, 160)}`,
      status: "PENDING_MIDWIFE_APPROVAL",
      created_at: ctx.now,
      updated_at: ctx.now,
    });
  }
}
