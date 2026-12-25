// Alur rujukan 4 langkah ke Puskesmas: kandidat → keputusan bidan → kirim → selesai.
// Transisi status divalidasi domain/referral.ts; modul ini mengeksekusi + audit.
import { nowIso, uuid } from "@server/infrastructure/db";
import {
  getReferral,
  insertReferral,
  latestCycle,
  updateReferralStatus,
} from "@server/modules/cycles/repository/cycles";
import { getChild } from "@server/modules/children/repository/children";
import { type UserRow } from "@server/modules/users/repository/users";
import { audit } from "@server/modules/shared/repository/audit";
import {
  transitionReferral,
  type ReferralAction,
} from "@server/modules/referrals/domain/referral";
import { DomainError } from "@server/modules/shared/service/workflow/errors";

/** Validasi transisi ada di domain/referral.ts; service hanya mengeksekusi + audit. */
function applyReferralTransition(
  actor: UserRow,
  referralId: string,
  action: ReferralAction,
) {
  const referral = getReferral(referralId, actor.posyandu_id);
  if (!referral) throw new DomainError(404, "Rujukan tidak ditemukan");
  const result = transitionReferral(referral.status, action);
  if (!result.ok) throw new DomainError(409, result.message);
  return { referral, to: result.to };
}

export function decideReferral(
  actor: UserRow,
  referralId: string,
  decision: "APPROVE" | "REJECT",
): void {
  const { to } = applyReferralTransition(actor, referralId, decision);
  updateReferralStatus(referralId, actor.posyandu_id, to, {
    decided_by: actor.id,
    decided_at: nowIso(),
  });
  audit({
    posyandu_id: actor.posyandu_id,
    actor_type: "MIDWIFE",
    actor_id: actor.id,
    entity_type: "referral",
    entity_id: referralId,
    action: decision === "APPROVE" ? "REFERRAL_APPROVED" : "REFERRAL_REJECTED",
  });
}

export function sendReferral(actor: UserRow, referralId: string): void {
  const { to } = applyReferralTransition(actor, referralId, "SEND");
  updateReferralStatus(referralId, actor.posyandu_id, to, {
    sent_at: nowIso(),
  });
  audit({
    posyandu_id: actor.posyandu_id,
    actor_type: "MIDWIFE",
    actor_id: actor.id,
    entity_type: "referral",
    entity_id: referralId,
    action: "REFERRAL_SENT_TO_PUSKESMAS",
  });
}

export function resolveReferral(
  actor: UserRow,
  referralId: string,
  notes?: string,
): void {
  const { to } = applyReferralTransition(actor, referralId, "RESOLVE");
  updateReferralStatus(referralId, actor.posyandu_id, to, {
    resolution_notes: notes?.trim()
      ? notes.trim()
      : "Sudah ditangani di Puskesmas",
  });
  audit({
    posyandu_id: actor.posyandu_id,
    actor_type: "MIDWIFE",
    actor_id: actor.id,
    entity_type: "referral",
    entity_id: referralId,
    action: "REFERRAL_RESOLVED",
    payload: { notes: notes ?? null },
  });
}

/** Bidan membuat kandidat rujukan manual dari detail ibu & balita (langkah 1). */
export function createReferral(
  actor: UserRow,
  childId: string,
  reason: string,
): { id: string } {
  if (!reason.trim()) throw new DomainError(400, "Alasan rujukan wajib diisi");
  const child = getChild(childId, actor.posyandu_id);
  if (!child) throw new DomainError(404, "Balita tidak ditemukan");
  const now = nowIso();
  const id = uuid();
  insertReferral({
    id,
    posyandu_id: actor.posyandu_id,
    cycle_id: latestCycle(actor.posyandu_id)?.id ?? null,
    child_id: child.id,
    source_task_id: null,
    reason: reason.trim(),
    status: "PENDING_MIDWIFE_APPROVAL",
    created_at: now,
    updated_at: now,
  });
  audit({
    posyandu_id: actor.posyandu_id,
    actor_type: "MIDWIFE",
    actor_id: actor.id,
    entity_type: "referral",
    entity_id: id,
    action: "REFERRAL_CREATED",
    payload: { child_id: child.id, reason: reason.trim() },
  });
  return { id };
}
