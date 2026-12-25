import { uuid } from "@server/infrastructure/db";
import { validateMeasurementImportRow } from "@server/modules/imports/domain/importValidation";
import { parseRows } from "@server/modules/imports/service/importBundle/payload";
import type { BundleContext } from "@server/modules/imports/service/importBundle/types";
import {
  recordAccepted,
  recordDuplicate,
  recordRejected,
} from "@server/modules/imports/service/importBundle/verdicts";

export function importMeasurements(ctx: BundleContext): void {
  const seenMeasurementKeys = new Set<string>();
  parseRows(ctx.measurementsCsv, "measurements").forEach((m, i) => {
    const rowNo = i + 2;
    const issue = validateMeasurementImportRow(m);
    if (issue) {
      recordRejected(
        ctx,
        "measurements",
        "measurements.csv",
        rowNo,
        m,
        issue.code,
        issue.message,
      );
      return;
    }
    const alias = (m.child_alias ?? "").trim();
    const childId = ctx.childIdByAlias.get(alias);
    if (!childId) {
      recordRejected(
        ctx,
        "measurements",
        "measurements.csv",
        rowNo,
        m,
        "UNKNOWN_CHILD",
        `Alias anak tidak dikenal: ${m.child_alias}`,
      );
      return;
    }
    const source = m.source || "POSYANDU";
    const measuredDate = m.measured_date.trim();
    const key = `${childId}|${measuredDate}|${source}`;
    if (seenMeasurementKeys.has(key)) {
      recordDuplicate(
        ctx,
        "measurements",
        "measurements.csv",
        rowNo,
        m,
        "DUPLICATE_MEASUREMENT",
        `Penimbangan ${alias} tanggal ${measuredDate} muncul lebih dari sekali di file ini — baris ini dilewati`,
      );
      return;
    }
    seenMeasurementKeys.add(key);
    const incomingPeriod = m.period?.trim() || measuredDate.slice(0, 7);
    const incomingHeight = m.height_cm ? Number(m.height_cm) : null;
    const incomingMarker = m.status_marker_from_source || null;
    const existingMeas = ctx.existingMeasurementsByKey.get(key);
    if (existingMeas) {
      const changed: string[] = [];
      if (existingMeas.weight_kg !== Number(m.weight_kg))
        changed.push("weight_kg");
      if (existingMeas.height_cm !== incomingHeight) changed.push("height_cm");
      if (existingMeas.period_label !== incomingPeriod)
        changed.push("period_label");
      if ((existingMeas.status_marker_from_source ?? null) !== incomingMarker)
        changed.push("status_marker_from_source");
      ctx.files.measurements.accepted++;
      if (changed.length === 0) {
        recordAccepted(
          ctx,
          "measurements",
          "measurements.csv",
          rowNo,
          m,
          "UNCHANGED",
          "Penimbangan sudah tercatat sama — tidak diubah.",
        );
      } else {
        ctx.measurementUpdateDrafts.push({
          id: existingMeas.id,
          weight_kg: Number(m.weight_kg),
          height_cm: incomingHeight,
          period_label: incomingPeriod,
          status_marker_from_source: incomingMarker,
        });
        recordAccepted(
          ctx,
          "measurements",
          "measurements.csv",
          rowNo,
          m,
          "UPDATED",
          `Penimbangan diperbarui: ${changed.join(", ")}.`,
        );
      }
      return;
    }
    ctx.measurementDrafts.push({
      id: uuid(),
      posyandu_id: ctx.posyanduId,
      child_id: childId,
      import_run_id: ctx.importRunId,
      measured_date: measuredDate,
      period_label: incomingPeriod,
      weight_kg: Number(m.weight_kg),
      height_cm: incomingHeight,
      source,
      status_marker_from_source: incomingMarker,
      created_at: ctx.now,
    });
    ctx.files.measurements.accepted++;
    recordAccepted(ctx, "measurements", "measurements.csv", rowNo, m);
  });
}
