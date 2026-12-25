import type { AgentToolDataset } from "@server/modules/agent/domain/agentTools/definitions";
import { scanTriage } from "@server/modules/agent/domain/agentTools/scanning";

export function getCoverageByRt(ds: AgentToolDataset, period: string) {
  const triage = scanTriage(ds, period);
  const flags = triage.needs_visit_flags;
  const flagByChild = new Map(flags.map((f) => [f.child_id, f]));
  const verificationByChild = new Map(
    triage.needs_verification_items.map((v) => [v.child_id, v]),
  );
  const missedByChild = new Map<string, number>();
  for (const im of ds.immunizations) {
    if (im.dose_status === "MISSED")
      missedByChild.set(im.child_id, (missedByChild.get(im.child_id) ?? 0) + 1);
  }
  const kaderByRt = new Map(
    (ds.kaderAssignments ?? []).map((a) => [a.rt_rw, a.kader_user_id]),
  );
  const byRt = new Map<
    string,
    {
      rt_rw: string;
      children: number;
      flagged_children: number;
      max_priority_score: number;
      missed_immunizations: number;
      needs_midwife_review: number;
      verification_children: number;
    }
  >();
  for (const c of ds.children) {
    const row = byRt.get(c.rt_rw) ?? {
      rt_rw: c.rt_rw,
      children: 0,
      flagged_children: 0,
      max_priority_score: 0,
      missed_immunizations: 0,
      needs_midwife_review: 0,
      verification_children: 0,
    };
    row.children++;
    const f = flagByChild.get(c.id);
    if (f) {
      row.flagged_children++;
      row.max_priority_score = Math.max(
        row.max_priority_score,
        f.priority_score,
      );
      if (f.needs_midwife_review) row.needs_midwife_review++;
    }
    if (verificationByChild.has(c.id)) row.verification_children++;
    row.missed_immunizations += missedByChild.get(c.id) ?? 0;
    byRt.set(c.rt_rw, row);
  }
  return [...byRt.values()]
    .map((r) => ({ ...r, kader_user_id: kaderByRt.get(r.rt_rw) ?? null }))
    .sort(
      (a, b) =>
        b.flagged_children - a.flagged_children ||
        b.max_priority_score - a.max_priority_score,
    );
}

export function getKaderWorkload(ds: AgentToolDataset) {
  const byKader = new Map<
    string,
    { kader_user_id: string; kader_label: string | null; rt_rw_list: string[] }
  >();
  for (const a of ds.kaderAssignments ?? []) {
    const row = byKader.get(a.kader_user_id) ?? {
      kader_user_id: a.kader_user_id,
      kader_label: a.kader_label ?? null,
      rt_rw_list: [],
    };
    if (!row.rt_rw_list.includes(a.rt_rw)) row.rt_rw_list.push(a.rt_rw);
    byKader.set(a.kader_user_id, row);
  }
  return [...byKader.values()]
    .map((row) => ({
      ...row,
      // Panduan beban mingguan dari pengaturan bidan — antrean tetap
      // disetujui bidan per anak, kapasitas tidak memotong kandidat.
      weekly_visit_capacity_per_kader:
        ds.scanConfig?.weeklyVisitCapacityPerKader ?? null,
    }))
    .sort((a, b) => a.rt_rw_list.join().localeCompare(b.rt_rw_list.join()));
}
