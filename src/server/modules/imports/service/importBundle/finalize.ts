import { db, uuid } from "@server/infrastructure/db";
import { evaluateImportThreshold } from "@server/modules/imports/domain/importValidation";
import {
  insertChild,
  insertImmunization,
  insertMeasurement,
  updateChildImportFields,
  updateImmunizationImportFields,
  updateMeasurementImportFields,
} from "@server/modules/children/repository/children";
import {
  insertImportRow,
  insertImportRowError,
  markImportConfirmed,
  setImportInserted,
  updateImportRunResult,
} from "@server/modules/imports/repository/imports";
import type {
  BundleContext,
  ImportBundleInput,
  ImportBundleResult,
} from "@server/modules/imports/service/importBundle/types";

export function finalizeImportBundle(
  ctx: BundleContext,
  input: ImportBundleInput,
): ImportBundleResult {
  // Seluruh penulisan finalize satu transaksi (UNIDA-510): gagal di
  // tengah tidak menyisakan impor parsial di data anak/timbang/imunisasi.
  return db.transaction(() => finalizeInTransaction(ctx, input))();
}

function finalizeInTransaction(
  ctx: BundleContext,
  input: ImportBundleInput,
): ImportBundleResult {
  const filesMeta = [
    { file: "children.csv", ...ctx.files.children },
    { file: "measurements.csv", ...ctx.files.measurements },
    { file: "immunizations.csv", ...ctx.files.immunizations },
  ];
  const validation = evaluateImportThreshold(filesMeta);
  // Gerbang threshold: hanya bila lolos ambang baris yang lolos format
  // dimasukkan ke data. Impor yang ditolak utuh tidak menyisakan data apa pun.
  const inserted = !validation.blocked;
  if (inserted) {
    for (const d of ctx.childDrafts) insertChild(d);
    for (const u of ctx.childUpdateDrafts)
      updateChildImportFields(u.id, u.fields);
    for (const d of ctx.measurementDrafts) insertMeasurement(d);
    for (const u of ctx.measurementUpdateDrafts)
      updateMeasurementImportFields(u.id, u);
    for (const d of ctx.immunizationDrafts) insertImmunization(d);
    for (const u of ctx.immunizationUpdateDrafts)
      updateImmunizationImportFields(u.id, u);
  }
  for (const r of ctx.verdictRows) {
    insertImportRow({
      id: uuid(),
      import_run_id: ctx.importRunId,
      source_file: r.file,
      row_number: r.row,
      payload: r.payload,
      verdict: r.verdict,
      error_code: r.code,
      error_message: r.message,
      created_at: ctx.now,
    });
  }
  for (const e of ctx.errors) {
    insertImportRowError({
      id: uuid(),
      import_run_id: ctx.importRunId,
      source_file: e.file,
      row_number: e.row,
      raw_payload: e.payload,
      error_code: e.code,
      error_message: e.message,
      created_at: ctx.now,
    });
  }
  const accepted =
    ctx.files.children.accepted +
    ctx.files.measurements.accepted +
    ctx.files.immunizations.accepted;
  const rejected = ctx.errors.length;
  // Tanpa konfirmasi langsung, bidan wajib menekan "konfirmasi impor"
  // sebelum snapshot dipakai agen — dengan baris ditolak statusnya
  // NEEDS_ATTENTION agar laporan error dibaca dulu. Impor yang melewati
  // threshold juga NEEDS_ATTENTION, tetapi konfirmasinya ditolak server
  // dan tidak ada barisnya yang masuk data (inserted=false di atas).
  const status = validation.blocked
    ? "NEEDS_ATTENTION"
    : input.confirmImmediately
      ? "CONFIRMED"
      : rejected > 0
        ? "NEEDS_ATTENTION"
        : "UPLOADED";
  updateImportRunResult(
    ctx.importRunId,
    status,
    accepted,
    rejected,
    ctx.now,
    filesMeta,
  );
  setImportInserted(ctx.importRunId, inserted, ctx.now);
  if (input.confirmImmediately && !validation.blocked) {
    markImportConfirmed(ctx.importRunId, input.uploadedBy, ctx.now);
  }
  return {
    importRunId: ctx.importRunId,
    childIdByAlias: ctx.childIdByAlias,
    accepted,
    rejected,
    updated: inserted ? ctx.updatedCount : 0,
    conflicts: inserted ? ctx.conflictCount : 0,
    unchanged: ctx.unchangedCount,
    duplicates:
      ctx.files.children.duplicates +
      ctx.files.measurements.duplicates +
      ctx.files.immunizations.duplicates,
    validation,
    inserted,
    files: ctx.files,
  };
}
