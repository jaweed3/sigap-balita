// Tugas kader di lapangan: mulai tugas, pesan WA template ke ibu, catat hasil kunjungan.
import { nowIso, uuid } from "@server/infrastructure/db";
import type { Notifier } from "@server/ports/notifier";
import {
  getOutcomeByMutation,
  getOutcomeByTaskId,
  getTask,
  insertOutcome,
  insertReferral,
  updateTaskStatus,
} from "@server/modules/cycles/repository/cycles";
import { getChild } from "@server/modules/children/repository/children";
import { findPosyandu } from "@server/modules/shared/repository/posyandus";
import { type UserRow } from "@server/modules/users/repository/users";
import { audit } from "@server/modules/shared/repository/audit";
import {
  ABSENCE_REASON_CODES,
  type AbsenceReasonCode,
  type OutcomeCode,
} from "@shared/types";
import {
  canStartKaderTask,
  isValidPromisedDate,
  outcomeRequiresNotes,
  taskStatusForOutcome,
} from "@shared/kaderSummary";
import { draftFollowUpMessage } from "@shared/followUp";
import { DomainError } from "@server/modules/shared/service/workflow/errors";

export function startTask(actor: UserRow, taskId: string): void {
  const task = getTask(taskId, actor.posyandu_id);
  if (!task) throw new DomainError(404, "Tugas tidak ditemukan");
  if (task.assigned_kader_id !== actor.id)
    throw new DomainError(403, "Tugas bukan milik Anda");
  // Replay antrean offline: start yang sudah tercatat di server tidak boleh
  // menjadi 409 saat respons pertama hilang. Alternatif "biarkan kader klik
  // ulang" ditolak karena UI akan melaporkan penolakan palsu.
  if (task.status === "IN_PROGRESS" && task.started_at) return;
  if (!canStartKaderTask(task.status)) {
    throw new DomainError(
      409,
      `Tugas berstatus ${task.status} tidak bisa dimulai — kunjungan hanya dari status Belum Dikunjungi atau Jadwal Ulang`,
    );
  }
  updateTaskStatus(task.id, "IN_PROGRESS", {
    started_at: task.started_at ?? nowIso(),
  });
}

/**
 * Kader mengirim pesan WA template ke ibu untuk tugasnya sendiri.
 * Teks SELALU dihasilkan server (template posyandu / draf tindak lanjut per
 * outcome) — client tidak bisa mengirim teks bebas, dan pesan hanya untuk
 * tugas yang sudah di-dispatch bidan (status ASSIGNED ke atas). Tindak
 * lanjut teks-baru tetap lewat review bidan (sendFollowUp).
 */
export async function sendKaderParentMessage(
  notifier: Notifier,
  actor: UserRow,
  taskId: string,
  kind: "reminder" | "followup",
): Promise<{
  delivered: boolean;
  queued?: boolean;
  duplicate?: boolean;
  templateCode: string;
}> {
  const task = getTask(taskId, actor.posyandu_id);
  if (!task) throw new DomainError(404, "Tugas tidak ditemukan");
  if (task.assigned_kader_id !== actor.id)
    throw new DomainError(403, "Tugas bukan milik Anda");
  const child = getChild(task.child_id, actor.posyandu_id);
  if (!child) throw new DomainError(404, "Balita tidak ditemukan");
  const posyandu = findPosyandu(actor.posyandu_id);

  let body: string;
  let templateCode: string;
  let idempotencyKey: string;

  if (kind === "reminder") {
    if (!["ASSIGNED", "IN_PROGRESS", "RESCHEDULED"].includes(task.status)) {
      throw new DomainError(
        409,
        "Pengingat hanya bisa dikirim untuk tugas yang belum/sedang dikunjungi",
      );
    }
    const templates = JSON.parse(posyandu?.message_templates ?? "{}");
    body = String(
      templates.REMINDER_PARENT ??
        "Assalamu'alaikum Bu {mother}, saya {kader} dari Posyandu. Anak Ibu belum tercatat ditimbang bulan ini. Balas 1 untuk kunjungan, 2 untuk posyandu.",
    )
      .replaceAll("{mother}", child.mother_name ?? "")
      .replaceAll("{kader}", actor.display_name);
    templateCode = "REMINDER_PARENT";
    idempotencyKey = `kader-reminder:${task.id}:${nowIso().slice(0, 10)}`;
  } else {
    const outcome = getOutcomeByTaskId(task.id);
    if (!outcome)
      throw new DomainError(
        409,
        "Hasil kunjungan belum tercatat — tindak lanjut tersedia setelah hasil dicatat",
      );
    if (task.status === "CLOSED")
      throw new DomainError(409, "Tugas siklus ini sudah ditutup bidan");
    let flags: unknown = [];
    try {
      flags = JSON.parse(task.reason_flags ?? "[]");
    } catch {
      flags = [];
    }
    body = draftFollowUpMessage({
      outcomeCode: outcome.outcome_code as OutcomeCode,
      motherName: child.mother_name,
      childName: child.child_name,
      posyanduName: posyandu?.name ?? null,
      reasonFlags: flags as never,
    });
    templateCode = "FOLLOWUP_PARENT";
    idempotencyKey = `kader-followup:${task.id}:${outcome.id}`;
  }

  const res = await notifier.send({
    posyanduId: actor.posyandu_id,
    taskId: task.id,
    recipientType: "PARENT",
    recipientUserId: null,
    recipientPseudonym: child.mother_name,
    recipientPhone: child.mother_phone ?? null,
    templateCode,
    renderedBody: body,
    idempotencyKey,
  });
  audit({
    posyandu_id: actor.posyandu_id,
    actor_type: "KADER",
    actor_id: actor.id,
    entity_type: "visit_task",
    entity_id: task.id,
    action: "KADER_PARENT_MESSAGE_SENT",
    payload: {
      kind,
      template_code: templateCode,
      delivered: res.delivered,
      queued: res.queued ?? false,
      duplicate: res.duplicate ?? false,
    },
  });
  return {
    delivered: res.delivered,
    queued: res.queued,
    duplicate: res.duplicate,
    templateCode,
  };
}

export function recordOutcome(
  actor: UserRow,
  taskId: string,
  outcomeCode: OutcomeCode,
  notes: string | undefined,
  clientMutationId: string,
  extras?: {
    absenceReason?: string | null;
    promisedDate?: string | null;
    weightKg?: number | null;
  },
): { status: string; duplicate?: boolean } {
  const task = getTask(taskId, actor.posyandu_id);
  if (!task) throw new DomainError(404, "Tugas tidak ditemukan");
  if (task.assigned_kader_id !== actor.id)
    throw new DomainError(403, "Tugas bukan milik Anda");
  if (getOutcomeByMutation(clientMutationId))
    return { status: task.status, duplicate: true };
  if (!["ASSIGNED", "IN_PROGRESS", "RESCHEDULED"].includes(task.status)) {
    throw new DomainError(
      409,
      `Hasil tidak bisa dicatat untuk tugas berstatus ${task.status}`,
    );
  }
  if (outcomeRequiresNotes(outcomeCode) && !notes?.trim()) {
    throw new DomainError(
      400,
      `Catatan wajib diisi untuk hasil "${outcomeCode}" agar bidan bisa menindaklanjuti`,
    );
  }
  const absenceReason = extras?.absenceReason ?? null;
  if (
    absenceReason != null &&
    !(ABSENCE_REASON_CODES as readonly string[]).includes(absenceReason)
  ) {
    throw new DomainError(400, "Alasan tidak datang tidak dikenal");
  }
  const promisedDate = extras?.promisedDate ?? null;
  if (promisedDate != null && !isValidPromisedDate(promisedDate)) {
    throw new DomainError(
      400,
      "Tanggal janji tidak valid (harus tanggal nyata, hari ini s.d. 90 hari ke depan)",
    );
  }
  const absenceReasonCode = absenceReason as AbsenceReasonCode | null;
  // Berat terstruktur (UNIDA-518): opsional, 0 < kg <= 35, 2 desimal.
  let weightKg: number | null = null;
  if (extras?.weightKg != null) {
    const raw = extras.weightKg;
    if (
      typeof raw !== "number" ||
      !Number.isFinite(raw) ||
      raw <= 0 ||
      raw > 35
    ) {
      throw new DomainError(
        400,
        "Berat badan harus lebih dari 0 dan maksimal 35 kg",
      );
    }
    weightKg = Math.round(raw * 100) / 100;
  }

  const now = nowIso();
  insertOutcome({
    id: uuid(),
    task_id: task.id,
    posyandu_id: actor.posyandu_id,
    reported_by: actor.id,
    outcome_code: outcomeCode,
    notes: notes ?? null,
    absence_reason: absenceReasonCode,
    promised_date: promisedDate,
    weight_kg: weightKg,
    client_mutation_id: clientMutationId,
    reported_at: now,
    created_at: now,
  });

  const status = taskStatusForOutcome(outcomeCode);
  updateTaskStatus(task.id, status, { completed_at: now });

  if (status === "ESCALATED") {
    insertReferral({
      id: uuid(),
      posyandu_id: actor.posyandu_id,
      cycle_id: task.cycle_id,
      child_id: task.child_id,
      source_task_id: task.id,
      reason: notes?.trim() || "Tanda bahaya dilaporkan kader saat kunjungan",
      status: "PENDING_MIDWIFE_APPROVAL",
      created_at: now,
      updated_at: now,
    });
  }

  audit({
    posyandu_id: actor.posyandu_id,
    actor_type: "KADER",
    actor_id: actor.id,
    entity_type: "visit_task",
    entity_id: task.id,
    action: "OUTCOME_RECORDED",
    payload: {
      outcome_code: outcomeCode,
      status,
      absence_reason: absenceReasonCode,
      promised_date: promisedDate,
      weight_kg: weightKg,
    },
  });
  return { status };
}
