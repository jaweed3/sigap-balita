import {
  getChild,
  listImmunizationsByChild,
  listMeasurementsByChild,
} from "@server/modules/children/repository/children";
import {
  latestCycle,
  listReferralsForCycle,
  listTasksForCycle,
} from "@server/modules/cycles/repository/cycles";
import { findPosyandu } from "@server/modules/shared/repository/posyandus";
import {
  assessMeasurements,
  attentionReasons,
  immunizationCounts,
} from "@server/modules/children/domain/growth";
import { DomainError } from "@server/modules/shared/service/workflowService";
import {
  enrichReferral,
  parse,
} from "@server/modules/summary/service/summary/shared";
import type { UserRow } from "@server/modules/users/repository/users";

/**
 * Detail penuh satu balita untuk modal bidan — pasangan dari list ramping
 * di `getChildrenMonitoring`. Di sini saja riwayat penimbangan/imunisasi
 * penuh, profil kesehatan, telepon ibu, dan JSON register WA tertunda
 * dikirim; list halaman tidak lagi membawa semua itu per anak.
 *
 * Bentuk DTO sengaja sama dengan item list lama (`{...child,
 * measurements, immunizations, active_task, ...}`) supaya
 * ChildDetailModal tidak perlu tahu sumbernya.
 */
export function getChildDetail(user: UserRow, childId: string) {
  const child = getChild(childId, user.posyandu_id);
  if (!child) throw new DomainError(404, "Data balita tidak ditemukan");

  const measurements = [...listMeasurementsByChild(childId)]
    .sort((a, b) => a.measured_date.localeCompare(b.measured_date))
    .map((m) => m);
  const assessed = assessMeasurements(measurements);
  const immunizations = listImmunizationsByChild(childId);

  const cycle = latestCycle(user.posyandu_id);
  const tasks = cycle
    ? listTasksForCycle(cycle.id).map((t) => ({
        ...t,
        reason_flags: parse(t.reason_flags),
      }))
    : [];
  const activeTask = tasks.find((t) => t.child_id === child.id) ?? null;
  const posyandu = findPosyandu(user.posyandu_id);
  const activeRefRow = cycle
    ? (listReferralsForCycle(cycle.id).find((r) => r.child_id === child.id) ??
      null)
    : null;

  const reasons = attentionReasons({
    measurements,
    immunizations,
    hasActiveTask: activeTask !== null,
    hasActiveReferral: activeRefRow !== null,
  });

  return {
    ...child,
    latest_measurement:
      assessed.length > 0 ? assessed[assessed.length - 1] : null,
    prev_measurement:
      assessed.length > 1 ? assessed[assessed.length - 2] : null,
    measurements: assessed,
    immunizations,
    immunization_counts: immunizationCounts(immunizations),
    active_task: activeTask,
    active_referral: activeRefRow
      ? enrichReferral(activeRefRow, posyandu?.puskesmas_name ?? null)
      : null,
    needs_attention: reasons.length > 0,
    attention_reasons: reasons,
  };
}
