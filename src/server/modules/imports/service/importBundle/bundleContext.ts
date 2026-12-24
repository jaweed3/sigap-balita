import {
  listChildren,
  listImmunizations,
  listMeasurements,
} from "@server/modules/children/repository/children";
import type { ChildRecord } from "@server/modules/children/repository/children";
import type {
  BundleContext,
  ImportBundleInput,
  ImportFileStat,
} from "@server/modules/imports/service/importBundle/types";

export function createBundleContext(
  input: ImportBundleInput,
  importRunId: string,
  now: string,
): BundleContext {
  const existingChildrenByAlias = new Map<string, ChildRecord>();
  for (const c of listChildren(input.posyanduId)) {
    existingChildrenByAlias.set(c.child_alias.trim(), c);
  }
  const existingMeasurementsByKey = new Map(
    listMeasurements(input.posyanduId).map(
      (m) => [`${m.child_id}|${m.measured_date}|${m.source}`, m] as const,
    ),
  );
  const existingImmunizationsByKey = new Map(
    listImmunizations(input.posyanduId).map(
      (i) => [`${i.child_id}|${i.antigen}|${i.due_date ?? ""}`, i] as const,
    ),
  );
  const emptyStat: ImportFileStat = {
    accepted: 0,
    rejected: 0,
    unchanged: 0,
    updated: 0,
    duplicates: 0,
    conflicts: 0,
  };
  return {
    posyanduId: input.posyanduId,
    importRunId,
    now,
    todayIso: now.slice(0, 10),
    childrenCsv: input.files.childrenCsv,
    measurementsCsv: input.files.measurementsCsv,
    immunizationsCsv: input.files.immunizationsCsv,
    files: {
      children: { ...emptyStat },
      measurements: { ...emptyStat },
      immunizations: { ...emptyStat },
    },
    errors: [],
    verdictRows: [],
    updatedCount: 0,
    unchangedCount: 0,
    conflictCount: 0,
    childIdByAlias: new Map(),
    existingChildrenByAlias,
    existingMeasurementsByKey,
    existingImmunizationsByKey,
    childDrafts: [],
    childUpdateDrafts: [],
    measurementDrafts: [],
    measurementUpdateDrafts: [],
    immunizationDrafts: [],
    immunizationUpdateDrafts: [],
  };
}
