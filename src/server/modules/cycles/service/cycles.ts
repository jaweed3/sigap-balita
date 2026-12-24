// Siklus pindaian & pengiriman tugas: template dispatch, kirim satu tugas, dispatch massal, tutup siklus.
import { nowIso } from "@server/infrastructure/db";
import type { Notifier } from "@server/ports/notifier";
import {
  closeCompletedTasks,
  getCycle,
  listApprovedTasks,
  updateCycleStatus,
  updateTaskStatus,
} from "@server/modules/cycles/repository/cycles";
import { findPosyandu } from "@server/modules/shared/repository/posyandus";
import {
  findUserById,
  type UserRow,
} from "@server/modules/users/repository/users";
import { audit } from "@server/modules/shared/repository/audit";
import { DomainError } from "@server/modules/shared/service/workflow/errors";

export function dispatchTemplates(posyanduId: string): Record<string, unknown> {
  try {
    return JSON.parse(
      findPosyandu(posyanduId)?.message_templates ?? "{}",
    ) as Record<string, unknown>;
  } catch {
    return {};
  }
}

/** Kirim satu tugas yang disetujui: status ASSIGNED + WA kader & ibu. */
export async function dispatchTaskNow(
  notifier: Notifier,
  posyanduId: string,
  cycleId: string,
  t: any,
  templates: Record<string, unknown>,
): Promise<{ delivered: number; queued: number }> {
  const now = nowIso();
  updateTaskStatus(t.id, "ASSIGNED", { assigned_at: now });
  const kader = findUserById(t.assigned_kader_id);
  const kaderName = kader?.display_name ?? "Kader";
  // Tugas dengan draf yang sudah disetujui bidan memakai teks hasil review
  // itu; tugas lama tanpa draf tetap memakai template posyandu.
  const approvedDraft =
    t.reminder_draft_status === "APPROVED" &&
    typeof t.reminder_draft === "string" &&
    t.reminder_draft.trim()
      ? t.reminder_draft
      : null;
  const parentBody =
    approvedDraft ??
    String(
      templates.REMINDER_PARENT ??
        "Assalamu'alaikum Bu {mother}, saya {kader} dari Posyandu. Anak Ibu belum tercatat ditimbang bulan ini. Balas 1 untuk kunjungan, 2 untuk posyandu.",
    )
      .replaceAll("{mother}", t.mother_name ?? "")
      .replaceAll("{kader}", kaderName);

  const a = await notifier.send({
    posyanduId,
    taskId: t.id,
    recipientType: "KADER",
    recipientUserId: t.assigned_kader_id,
    recipientPseudonym: null,
    templateCode: "TASK_ASSIGNED",
    renderedBody: `Tugas kunjungan ${t.child_name ?? "balita"} (${t.rt_rw}). Buka daftar tugas untuk detailnya.`,
    idempotencyKey: `dispatch:${cycleId}:${t.id}:kader`,
  });
  const b = await notifier.send({
    posyanduId,
    taskId: t.id,
    recipientType: "PARENT",
    recipientUserId: null,
    recipientPseudonym: t.mother_name,
    recipientPhone: t.mother_phone ?? null,
    templateCode: "REMINDER_PARENT",
    renderedBody: parentBody,
    idempotencyKey: `dispatch:${cycleId}:${t.id}:parent`,
  });
  return {
    delivered: (a.delivered ? 1 : 0) + (b.delivered ? 1 : 0),
    queued: (a.queued ? 1 : 0) + (b.queued ? 1 : 0),
  };
}

export async function dispatchCycle(
  notifier: Notifier,
  actor: UserRow,
  cycleId: string,
): Promise<{
  dispatched: number;
  delivered: number;
  queued: number;
  messages: number;
}> {
  const cycle = getCycle(cycleId, actor.posyandu_id);
  if (!cycle) throw new DomainError(404, "Siklus tidak ditemukan");
  const tasks = listApprovedTasks(cycleId);
  const templates = dispatchTemplates(actor.posyandu_id);
  const now = nowIso();
  let delivered = 0;
  let queued = 0;

  for (const t of tasks) {
    const result = await dispatchTaskNow(
      notifier,
      actor.posyandu_id,
      cycle.id,
      t,
      templates,
    );
    delivered += result.delivered;
    queued += result.queued;
  }

  // DISPATCHED berarti dispatch nyata terjadi — siklus tanpa tugas
  // ter-approve tidak boleh berstatus itu hanya karena endpoint dipanggil.
  if (tasks.length > 0) {
    updateCycleStatus(cycle.id, "DISPATCHED", { dispatched_at: now });
    audit({
      posyandu_id: actor.posyandu_id,
      actor_type: "MIDWIFE",
      actor_id: actor.id,
      entity_type: "scan_cycle",
      entity_id: cycle.id,
      action: "CYCLE_DISPATCHED",
      payload: { tasks: tasks.length, delivered, queued },
    });
  }
  // `messages` dipertahankan sebagai alias delivered untuk kompatibilitas pemanggil lama.
  return { dispatched: tasks.length, delivered, queued, messages: delivered };
}

export function closeCycle(actor: UserRow, cycleId: string): void {
  const now = nowIso();
  const cycle = getCycle(cycleId, actor.posyandu_id);
  if (!cycle) throw new DomainError(404, "Siklus tidak ditemukan");
  closeCompletedTasks(cycle.id, actor.id, now);
  updateCycleStatus(cycle.id, "CLOSED", {
    closed_by: actor.id,
    closed_at: now,
  });
  audit({
    posyandu_id: actor.posyandu_id,
    actor_type: "MIDWIFE",
    actor_id: actor.id,
    entity_type: "scan_cycle",
    entity_id: cycle.id,
    action: "CYCLE_CLOSED",
  });
}
