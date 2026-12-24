import type { AgentToolDataset } from "@server/modules/agent/domain/agentTools/definitions";
import {
  ageMonthsAt,
  resolveChild,
  scanTriage,
} from "@server/modules/agent/domain/agentTools/scanning";

export function getChildHistory(
  ds: AgentToolDataset,
  ref: string,
  period: string,
) {
  const child = resolveChild(ds, ref);
  const rows = ds.measurements
    .filter((m) => m.child_id === child.id)
    .sort((a, b) => a.measured_date.localeCompare(b.measured_date));
  const imms = ds.immunizations.filter((i) => i.child_id === child.id);
  const triage = scanTriage(ds, period);
  const flag =
    triage.needs_visit_flags.find((f) => f.child_id === child.id) ?? null;
  const verification =
    triage.needs_verification_items.find((v) => v.child_id === child.id) ??
    null;
  const last = rows[rows.length - 1];
  const prev = rows.length > 1 ? rows[rows.length - 2] : null;
  return {
    child_alias: child.child_alias,
    rt_rw: child.rt_rw,
    sex: child.sex,
    date_of_birth: child.date_of_birth,
    age_months: ageMonthsAt(child.date_of_birth, period),
    has_kia_book: Number(child.has_kia_book ?? 0) === 1,
    measurements_total: rows.length,
    measurements: rows.slice(-12).map((m) => ({
      period_label: m.period_label,
      weight_kg: m.weight_kg,
      status_marker_from_source: m.status_marker_from_source,
    })),
    last_weight_change_kg:
      last && prev
        ? Math.round((last.weight_kg - prev.weight_kg) * 100) / 100
        : null,
    immunizations: {
      missed: imms
        .filter((i) => i.dose_status === "MISSED")
        .map((i) => i.antigen),
      due: imms.filter((i) => i.dose_status === "DUE").map((i) => i.antigen),
      given_count: imms.filter((i) => i.dose_status === "GIVEN").length,
    },
    scan: flag
      ? {
          codes: flag.codes,
          reasons: flag.reasons,
          priority_score: flag.priority_score,
          needs_midwife_review: flag.needs_midwife_review,
        }
      : null,
    data_verification: verification
      ? {
          issue_codes: verification.issue_codes,
          reasons: verification.reasons,
        }
      : null,
  };
}
