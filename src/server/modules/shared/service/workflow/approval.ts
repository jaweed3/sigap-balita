// Persetujuan bidan atas tugas hasil pindaian agen: setujui, setujui+dispatch, tunda.
import { nowIso } from "@server/infrastructure/db";
import type { Notifier } from "@server/ports/notifier";
import {
  getTask,
  getTaskForDispatch,
  updateTaskStatus,
} from "@server/modules/cycles/repository/cycles";
import {
  findUserById,
  type UserRow,
} from "@server/modules/users/repository/users";
import { audit } from "@server/modules/shared/repository/audit";
import { DomainError } from "@server/modules/shared/service/workflow/errors";
import {
  dispatchTaskNow,
  dispatchTemplates,
} from "@server/modules/cycles/service/cycles";

export function approveTask(
  actor: UserRow,
  taskId: string,
  assignedKaderId?: string,
): void {
  const task = getTask(taskId, actor.posyandu_id);
  if (!task) throw new DomainError(404, "Tugas tidak ditemukan");
  if (task.reminder_draft_status === "REJECTED") {
    throw new DomainError(409, "Usulan draf pengingat sudah ditolak bidan");
  }
  if (assignedKaderId) {
    const kader = findUserById(assignedKaderId);
    if (
      !kader ||
      kader.role !== "KADER" ||
      kader.posyandu_id !== actor.posyandu_id
    ) {
      throw new DomainError(400, "Kader penerima tugas tidak valid");
    }
  }
  updateTaskStatus(task.id, "APPROVED", {
    approved_by: actor.id,
    approved_at: nowIso(),
    postponement_reason: null,
    ...(assignedKaderId ? { assigned_kader_id: assignedKaderId } : {}),
    ...(task.reminder_draft_status
      ? { reminder_draft_status: "APPROVED" }
      : {}),
  });
  audit({
    posyandu_id: actor.posyandu_id,
    actor_type: "MIDWIFE",
    actor_id: actor.id,
    entity_type: "visit_task",
    entity_id: task.id,
    action: "TASK_APPROVED",
    ...(assignedKaderId
      ? { payload: { assigned_kader_id: assignedKaderId } }
      : {}),
  });
  if (task.reminder_draft_status) {
    audit({
      posyandu_id: actor.posyandu_id,
      actor_type: "MIDWIFE",
      actor_id: actor.id,
      entity_type: "visit_task",
      entity_id: task.id,
      action: "REMINDER_DRAFT_APPROVED",
    });
  }
}

/**
 * Setujui satu tugas sekaligus kirim: ubah kader penerima (override dari
 * penugasan wilayah RT) bila diberikan, approve, lalu dispatch tugas itu
 * saja — WA ke kader penerima + pengingat WA ke ibu. Idempoten per
 * siklus+tugas di layer notifier seperti dispatch massal.
 */
export async function approveAndDispatch(
  notifier: Notifier,
  actor: UserRow,
  taskId: string,
  assignedKaderId?: string,
): Promise<{
  dispatched: number;
  delivered: number;
  queued: number;
  messages: number;
  kader_id: string;
  kader_label: string;
}> {
  const task = getTask(taskId, actor.posyandu_id);
  if (!task) throw new DomainError(404, "Tugas tidak ditemukan");
  if (!["PENDING_MIDWIFE_APPROVAL", "DRAFT"].includes(task.status as string)) {
    throw new DomainError(409, "Tugas tidak sedang menunggu persetujuan");
  }
  approveTask(actor, taskId, assignedKaderId);
  const enriched = getTaskForDispatch(taskId, actor.posyandu_id);
  const templates = dispatchTemplates(actor.posyandu_id);
  const result = await dispatchTaskNow(
    notifier,
    actor.posyandu_id,
    task.cycle_id as string,
    enriched,
    templates,
  );
  const kaderId = (enriched?.assigned_kader_id ?? "") as string;
  const kaderLabel = findUserById(kaderId)?.display_name ?? "Kader";
  audit({
    posyandu_id: actor.posyandu_id,
    actor_type: "MIDWIFE",
    actor_id: actor.id,
    entity_type: "visit_task",
    entity_id: taskId,
    action: "TASK_DISPATCHED",
    payload: {
      kader_id: kaderId,
      delivered: result.delivered,
      queued: result.queued,
    },
  });
  return {
    dispatched: 1,
    delivered: result.delivered,
    queued: result.queued,
    messages: result.delivered,
    kader_id: kaderId,
    kader_label: kaderLabel,
  };
}

export function postponeTask(
  actor: UserRow,
  taskId: string,
  reason: string,
): void {
  if (!reason.trim())
    throw new DomainError(400, "Alasan penundaan wajib diisi");
  const task = getTask(taskId, actor.posyandu_id);
  if (!task) throw new DomainError(404, "Tugas tidak ditemukan");
  updateTaskStatus(task.id, "DRAFT", { postponement_reason: reason.trim() });
  audit({
    posyandu_id: actor.posyandu_id,
    actor_type: "MIDWIFE",
    actor_id: actor.id,
    entity_type: "visit_task",
    entity_id: task.id,
    action: "TASK_POSTPONED",
    decision_reason: reason.trim(),
  });
}
