import type { ReminderDraftView } from "@shared/types";

const STATUS_LABEL: Record<string, string> = {
  PENDING_MIDWIFE_APPROVAL: "Menunggu persetujuan bidan",
  EDITED: "Sudah diedit bidan",
  REJECTED: "Ditolak bidan",
  APPROVED: "Disetujui bidan",
};

const SOURCE_LABEL: Record<string, string> = {
  LLM_TOOL: "Draf dari agen",
  DETERMINISTIC_FALLBACK: "Draf otomatis",
  MIDWIFE_EDITED: "Diedit bidan",
};

const FOLLOW_UP_LABEL: Record<string, string> = {
  TINDAK_LANJUT_UMUM: "Pengingat layanan umum",
  TIDAK_DITIMBANG: "Tidak ditimbang bulan ini",
  BERAT_TIDAK_NAIK: "Berat tidak naik",
  IMUNISASI: "Imunisasi",
};

/** Tampilan status draf dari baris tugas yang sudah dimuat /summary,
 *  untuk draf yang keputusannya sudah final (GET draf menolak 409). */
export function draftViewFromTask(task: any): ReminderDraftView | null {
  const status = String(task?.reminder_draft_status ?? "");
  if (!status) return null;
  const pengiriman =
    status === "REJECTED"
      ? "Ditolak, tidak ada pesan masuk outbox"
      : status === "APPROVED"
        ? "Disetujui, pesan masuk outbox saat pengiriman"
        : "Menunggu persetujuan, belum ada pesan masuk outbox";
  return {
    task_id: String(task.id ?? ""),
    child_alias: String(task.child_alias ?? ""),
    draf: String(task.reminder_draft ?? ""),
    alasan_tindak_lanjut:
      FOLLOW_UP_LABEL[String(task.reminder_follow_up_reason ?? "")] ??
      "Pengingat layanan umum",
    status: STATUS_LABEL[status] ?? "Menunggu persetujuan bidan",
    sumber:
      SOURCE_LABEL[String(task.reminder_draft_source ?? "")] ?? "Draf otomatis",
    prioritas: Number(task.priority_score ?? 0),
    diedit_oleh: null,
    diedit_pada: task.reminder_draft_edited_at ?? null,
    alasan_penolakan: task.reminder_rejected_reason ?? null,
    pengiriman,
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
