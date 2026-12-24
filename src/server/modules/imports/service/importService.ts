import { nowIso, uuid } from "@server/infrastructure/db";
import { assertCsvRowLimit } from "@server/modules/imports/domain/importNormalize";
import { insertImportRun } from "@server/modules/imports/repository/imports";
import { createBundleContext } from "@server/modules/imports/service/importBundle/bundleContext";
import { importChildren } from "@server/modules/imports/service/importBundle/childrenImport";
import { finalizeImportBundle } from "@server/modules/imports/service/importBundle/finalize";
import { importImmunizations } from "@server/modules/imports/service/importBundle/immunizationsImport";
import { importMeasurements } from "@server/modules/imports/service/importBundle/measurementsImport";
import type {
  ImportBundleInput,
  ImportBundleResult,
} from "@server/modules/imports/service/importBundle/types";

export { childFieldsFromPayload } from "@server/modules/imports/service/importBundle/payload";
export type { ChildImportFields } from "@server/modules/imports/service/importBundle/payload";
export type {
  ImportBundleInput,
  ImportBundleResult,
  ImportFileStat,
} from "@server/modules/imports/service/importBundle/types";

/**
 * Mengimpor satu bundle tidy-CSV (format mengikuti register Format 2 /
 * kohort / e-PPGBM / ASIK). Dua tahap: semua baris divalidasi dulu
 * (verdict diterima/ditolak per baris), baru baris yang lolos format
 * dimasukkan ke data — baris gagal format TIDAK PERNAH masuk tabel
 * anak/timbang/imunisasi. Bila proporsi yang ditolak melewati ambang
 * (domain/importValidation), seluruh impor ditolak: tidak ada satu pun
 * baris yang dimasukkan, bidan disuruh merevisi file di sumbernya.
 *
 * Snapshot bulanan penuh boleh diimpor ulang (upsert-with-diff): baris yang
 * sudah ada dibandingkan field-per-field — identik dicatat UNCHANGED,
 * berbeda diperbarui dan dicatat UPDATED (koreksi profil/BB/status imunisasi
 * tidak lagi tertolak sebagai duplikat), baru ditambahkan. Duplikat memang
 * di dalam file yang sama tetap ditolak.
 */
export async function importBundle(
  input: ImportBundleInput,
): Promise<ImportBundleResult> {
  // Batas baris dicek sebelum run dibuat agar file raksasa tidak
  // menyisakan import_run yatim berstatus VALIDATING (UNIDA-510).
  assertCsvRowLimit(input.files.childrenCsv);
  assertCsvRowLimit(input.files.measurementsCsv);
  assertCsvRowLimit(input.files.immunizationsCsv);
  const now = nowIso();
  const importRunId = uuid();
  insertImportRun({
    id: importRunId,
    posyandu_id: input.posyanduId,
    uploaded_by: input.uploadedBy,
    period_label: input.period,
    status: "VALIDATING",
    files_meta: [
      { file: "children.csv" },
      { file: "measurements.csv" },
      { file: "immunizations.csv" },
    ],
    accepted_count: 0,
    rejected_count: 0,
    confirmed_by: null,
    confirmed_at: null,
    created_at: now,
    updated_at: now,
  });
  const ctx = createBundleContext(input, importRunId, now);
  importChildren(ctx);
  importMeasurements(ctx);
  importImmunizations(ctx);
  return finalizeImportBundle(ctx, input);
}
