import type { ReminderDraftView } from "@shared/types";
import {
  followUpReasonLabel,
  reminderDraftPengirimanLabel,
  REMINDER_DRAFT_SOURCE_LABELS,
  REMINDER_DRAFT_STATUS_LABELS,
} from "@shared/reminderDraftLabels";

/** Tampilan status draf dari baris tugas yang sudah dimuat /summary,
 *  untuk draf yang keputusannya sudah final (GET draf menolak 409). */
export function draftViewFromTask(task: any): ReminderDraftView | null {
  const status = String(task?.reminder_draft_status ?? "");
  if (!status) return null;
  return {
    task_id: String(task.id ?? ""),
    child_alias: String(task.child_alias ?? ""),
    draf: String(task.reminder_draft ?? ""),
    alasan_tindak_lanjut: followUpReasonLabel(task.reminder_follow_up_reason),
    status:
      REMINDER_DRAFT_STATUS_LABELS[status] ??
      REMINDER_DRAFT_STATUS_LABELS.PENDING_MIDWIFE_APPROVAL,
    sumber:
      REMINDER_DRAFT_SOURCE_LABELS[String(task.reminder_draft_source ?? "")] ??
      REMINDER_DRAFT_SOURCE_LABELS.DETERMINISTIC_FALLBACK,
    prioritas: Number(task.priority_score ?? 0),
    diedit_oleh: null,
    diedit_pada: task.reminder_draft_edited_at ?? null,
    alasan_penolakan: task.reminder_rejected_reason ?? null,
    pengiriman: reminderDraftPengirimanLabel(status),
  };
}

/** Tugas yang punya draf pengingat agen, urut mengikuti prioritas server. */
export function draftCandidateTasks(tasks: readonly any[]): any[] {
  return tasks.filter((t) => !!t?.reminder_draft_status);
}

/** Draf masih bisa diubah atau diputuskan bidan bila tugas menunggu dan
 *  status draf belum final. */
export function canReviewDraft(view: ReminderDraftView | null): boolean {
  if (!view) return false;
  return view.status !== "Disetujui bidan" && view.status !== "Ditolak bidan";
}
