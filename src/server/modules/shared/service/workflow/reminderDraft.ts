// Review draf pengingat oleh bidan: lihat, edit teks + prioritas, tolak.
import type { ReminderDraftView } from "@shared/types";
import { audit } from "@server/modules/shared/repository/audit";
import {
  getTaskForDispatch,
  updateTaskStatus,
} from "@server/modules/cycles/repository/cycles";
import {
  findUserById,
  type UserRow,
} from "@server/modules/users/repository/users";
import { FOLLOW_UP_REASON_LABELS } from "@server/modules/agent/domain/agentTools/reminderDraft";
import { DomainError } from "@server/modules/shared/service/workflow/errors";

export const REMINDER_DRAFT_MAX_LENGTH = 1000;
export const PRIORITY_MIN = 0;
export const PRIORITY_MAX = 100;

const ACTIVE_DRAFT_STATUSES = ["PENDING_MIDWIFE_APPROVAL", "EDITED"];

const DRAFT_STATUS_LABEL: Record<string, string> = {
  PENDING_MIDWIFE_APPROVAL: "Menunggu persetujuan bidan",
  EDITED: "Sudah diedit bidan",
  REJECTED: "Ditolak bidan",
  APPROVED: "Disetujui bidan",
};

const DRAFT_SOURCE_LABEL: Record<string, string> = {
  LLM_TOOL: "Draf dari agen",
  DETERMINISTIC_FALLBACK: "Draf otomatis",
  MIDWIFE_EDITED: "Diedit bidan",
};

/** DTO siap render UI: istilah bahasa Indonesia, tanpa kode teknis mentah. */
export function toReminderDraftView(task: any): ReminderDraftView {
  const status = String(task.reminder_draft_status ?? "");
  const source = String(task.reminder_draft_source ?? "");
  const followUpReason = task.reminder_follow_up_reason;
  const pengiriman =
    status === "REJECTED"
      ? "Ditolak, tidak ada pesan masuk outbox"
      : status === "APPROVED"
        ? "Disetujui, pesan masuk outbox saat pengiriman"
        : "Menunggu persetujuan, belum ada pesan masuk outbox";
  return {
    task_id: task.id,
    child_alias: task.child_alias ?? "",
    draf: task.reminder_draft ?? "",
    alasan_tindak_lanjut:
      FOLLOW_UP_REASON_LABELS[
        followUpReason as keyof typeof FOLLOW_UP_REASON_LABELS
      ] ?? "Pengingat layanan umum",
    status: DRAFT_STATUS_LABEL[status] ?? "Menunggu persetujuan bidan",
    sumber: DRAFT_SOURCE_LABEL[source] ?? "Draf otomatis",
    prioritas: Number(task.priority_score ?? 0),
    diedit_oleh: task.reminder_draft_edited_by
      ? (findUserById(task.reminder_draft_edited_by)?.display_name ?? "Bidan")
      : null,
    diedit_pada: task.reminder_draft_edited_at ?? null,
    alasan_penolakan: task.reminder_rejected_reason ?? null,
    pengiriman,
  };
}

function activeDraftFor(actor: UserRow, taskId: string): any {
  const task = getTaskForDispatch(taskId, actor.posyandu_id);
  if (!task) throw new DomainError(404, "Tugas tidak ditemukan");
  if (!task.reminder_draft_status) {
    throw new DomainError(
      404,
      "Draf pengingat tidak ditemukan untuk tugas ini",
    );
  }
  if (task.status !== "PENDING_MIDWIFE_APPROVAL") {
    throw new DomainError(409, "Tugas tidak sedang menunggu persetujuan bidan");
  }
  if (!ACTIVE_DRAFT_STATUSES.includes(task.reminder_draft_status)) {
    throw new DomainError(
      409,
      task.reminder_draft_status === "REJECTED"
        ? "Usulan draf pengingat sudah ditolak bidan"
        : "Draf pengingat sudah disetujui",
    );
  }
  return task;
}

/** Ambil satu draf milik posyandu bidan untuk ditinjau di UI. */
export function getReminderDraft(
  actor: UserRow,
  taskId: string,
): ReminderDraftView {
  const task = activeDraftFor(actor, taskId);
  return toReminderDraftView(task);
}

/**
 * Simpan edit bidan pada teks draf dan/atau prioritas tugas. Tidak mengirim
 * pesan apa pun; perubahan tercatat di audit trail.
 */
export function editReminderDraft(
  actor: UserRow,
  taskId: string,
  input: { text?: string; priority_score?: number },
): { ok: true; draf: ReminderDraftView } {
  const task = activeDraftFor(actor, taskId);
  const hasText = input.text !== undefined;
  const hasPriority = input.priority_score !== undefined;
  if (!hasText && !hasPriority) {
    throw new DomainError(400, "Teks draf atau prioritas wajib diubah");
  }
  const text = hasText ? (input.text?.trim() ?? "") : null;
  if (hasText && !text) {
    throw new DomainError(400, "Teks draf pengingat wajib diisi");
  }
  if (text && text.length > REMINDER_DRAFT_MAX_LENGTH) {
    throw new DomainError(
      400,
      `Teks draf terlalu panjang (maksimal ${REMINDER_DRAFT_MAX_LENGTH} karakter)`,
    );
  }
  let priority: number | null = null;
  if (hasPriority) {
    const value = input.priority_score;
    if (
      typeof value !== "number" ||
      !Number.isInteger(value) ||
      value < PRIORITY_MIN ||
      value > PRIORITY_MAX
    ) {
      throw new DomainError(
        400,
        `Prioritas harus berupa angka bulat ${PRIORITY_MIN} sampai ${PRIORITY_MAX}`,
      );
    }
    priority = value;
  }

  const at = new Date().toISOString();
  updateTaskStatus(task.id, task.status, {
    ...(text !== null ? { reminder_draft: text } : {}),
    ...(priority !== null ? { priority_score: priority } : {}),
    reminder_draft_status: "EDITED",
    reminder_draft_source: "MIDWIFE_EDITED",
    reminder_draft_edited_by: actor.id,
    reminder_draft_edited_at: at,
  });
  audit({
    posyandu_id: actor.posyandu_id,
    actor_type: "MIDWIFE",
    actor_id: actor.id,
    entity_type: "visit_task",
    entity_id: task.id,
    action: "REMINDER_DRAFT_EDITED",
    payload: {
      text_changed: text !== null,
      priority_changed: priority !== null,
      ...(priority !== null
        ? { prior_priority: task.priority_score, new_priority: priority }
        : {}),
    },
  });
  return {
    ok: true,
    draf: toReminderDraftView(getTaskForDispatch(task.id, actor.posyandu_id)),
  };
}

/** Tolak usulan draf: tidak dispatch dan tidak ada pesan yang masuk outbox. */
export function rejectReminderDraft(
  actor: UserRow,
  taskId: string,
  reason?: string,
): { ok: true; draf: ReminderDraftView } {
  const task = activeDraftFor(actor, taskId);
  const alasan = reason?.trim() || "Usulan draf pengingat ditolak bidan";
  if (alasan.length > REMINDER_DRAFT_MAX_LENGTH) {
    throw new DomainError(
      400,
      `Alasan penolakan terlalu panjang (maksimal ${REMINDER_DRAFT_MAX_LENGTH} karakter)`,
    );
  }
  updateTaskStatus(task.id, "DRAFT", {
    postponement_reason: alasan,
    reminder_draft_status: "REJECTED",
    reminder_rejected_reason: alasan,
  });
  audit({
    posyandu_id: actor.posyandu_id,
    actor_type: "MIDWIFE",
    actor_id: actor.id,
    entity_type: "visit_task",
    entity_id: task.id,
    action: "REMINDER_DRAFT_REJECTED",
    decision_reason: alasan,
  });
  return {
    ok: true,
    draf: toReminderDraftView(getTaskForDispatch(task.id, actor.posyandu_id)),
  };
}

/**
 * Label pengiriman yang jujur untuk respons persetujuan: pesan di outbox
 * simulasi tidak pernah diklaim sudah terkirim ke WhatsApp.
 */
export function deliveryLabel(
  provider: string,
  delivered: number,
  queued: number,
): string {
  if (delivered > 0 && queued === 0) return "Terkirim ke WhatsApp";
  if (queued > 0 && delivered === 0) {
    return provider === "simulated"
      ? "Tercatat di outbox simulasi, belum terkirim ke WhatsApp"
      : "Tercatat di outbox, belum terkirim ke WhatsApp";
  }
  return "Tidak ada pesan yang masuk outbox";
}
