import { audit } from "@server/modules/shared/repository/audit";
import {
  getImportRun,
  markImportConfirmed,
} from "@server/modules/imports/repository/imports";
import type { UserRow } from "@server/modules/users/repository/users";
import { nowIso } from "@server/infrastructure/db";
import {
  evaluateImportThreshold,
  isValidPeriodLabel,
} from "@server/modules/imports/domain/importValidation";
import { mapRegisterCsvText } from "@server/modules/imports/domain/importNormalize";
import { wideRegisterToTidy } from "@server/modules/shared/domain/registerWide";
import { spreadsheetInputToCsvText } from "@server/modules/shared/domain/spreadsheet";
import {
  importBundle,
  type ImportBundleResult,
} from "@server/modules/imports/service/importService";
import { DomainError } from "@server/modules/shared/service/workflowService";
import {
  getImportDetail,
  parseFilesMeta,
  toImportDetail,
} from "@server/modules/imports/service/importApi/detail";
import {
  CONFIRMABLE_STATUSES,
  CONFIRMED_STATUSES,
  type ImportRunDetail,
} from "@server/modules/imports/service/importApi/types";

/**
 * Unggah bundle CSV oleh bidan (Tahap 1): validasi per baris selesai di
 * `importBundle` dengan status UPLOADED/NEEDS_ATTENTION — data belum
 * dipakai agen sebelum bidan menekan konfirmasi.
 */
type ImportUploadInput = string | ArrayBuffer | Uint8Array;

/** Batas ukuran satu file impor; ditegakkan juga di skema route (`t.File`). */
export const IMPORT_MAX_FILE_BYTES = 10 * 1024 * 1024;
/** Batas total semua file dalam satu permintaan impor (UNIDA-510). */
export const IMPORT_MAX_TOTAL_BYTES = 20 * 1024 * 1024;

function assertImportSize(input: ImportUploadInput, label: string): void {
  const size =
    typeof input === "string"
      ? new TextEncoder().encode(input).length
      : input.byteLength;
  if (size > IMPORT_MAX_FILE_BYTES) {
    throw new DomainError(
      413,
      `File ${label} terlalu besar (maksimal ${IMPORT_MAX_FILE_BYTES / (1024 * 1024)} MB). Kecilkan file atau bagi per periode.`,
    );
  }
}

/**
 * Unggahan bidan boleh berupa teks CSV (format apa pun yang dinormalisasi
 * domain/importNormalize) atau buffer .xlsx. Konversi spreadsheet gagal
 * dengan pesan 400 berbahasa Indonesia, bukan 500.
 */
function toCsvText(
  input: ImportUploadInput | undefined,
  label: string,
): string | undefined {
  if (input === undefined) return undefined;
  assertImportSize(input, label);
  try {
    return spreadsheetInputToCsvText(input);
  } catch (e) {
    throw new DomainError(
      400,
      `File ${label} tidak bisa dibaca: ${e instanceof Error ? e.message : "format tidak dikenali"}`,
    );
  }
}

export async function uploadImportForBidan(
  actor: UserRow,
  input: {
    period: string;
    /** Mode 1 file: register lebar gaya Format 2 — dipecah server menjadi tidy. */
    registerCsv?: ImportUploadInput;
    /** Mode 3 file: ekspor tidy terpisah per sumber sistem. */
    childrenCsv?: ImportUploadInput;
    measurementsCsv?: ImportUploadInput;
    immunizationsCsv?: ImportUploadInput;
  },
): Promise<ImportRunDetail> {
  const period = input.period.trim();
  if (!isValidPeriodLabel(period)) {
    throw new DomainError(400, "Format periode tidak valid. Contoh: 2026-12");
  }
  let tidy: {
    childrenCsv: string;
    measurementsCsv: string;
    immunizationsCsv: string;
  };
  let source: "register-1-file" | "tiga-file";
  const registerText = toCsvText(input.registerCsv, "register");
  if (registerText?.trim()) {
    try {
      tidy = wideRegisterToTidy(mapRegisterCsvText(registerText));
    } catch (e) {
      throw new DomainError(
        400,
        e instanceof Error ? e.message : "File register tidak bisa dibaca.",
      );
    }
    source = "register-1-file";
  } else {
    const childrenText = toCsvText(input.childrenCsv, "children.csv");
    const measurementsText = toCsvText(
      input.measurementsCsv,
      "measurements.csv",
    );
    const immunizationsText = toCsvText(
      input.immunizationsCsv,
      "immunizations.csv",
    );
    for (const [label, text] of [
      ["children.csv", childrenText],
      ["measurements.csv", measurementsText],
      ["immunizations.csv", immunizationsText],
    ] as const) {
      if (!text?.trim()) {
        throw new DomainError(
          400,
          `File ${label} kosong — pilih 1 file register, atau ketiga file terpisah yang berisi data`,
        );
      }
    }
    tidy = {
      childrenCsv: childrenText as string,
      measurementsCsv: measurementsText as string,
      immunizationsCsv: immunizationsText as string,
    };
    source = "tiga-file";
  }
  const totalBytes = [
    tidy.childrenCsv,
    tidy.measurementsCsv,
    tidy.immunizationsCsv,
  ].reduce((sum, text) => sum + new TextEncoder().encode(text).length, 0);
  if (totalBytes > IMPORT_MAX_TOTAL_BYTES) {
    throw new DomainError(
      413,
      `Total file impor terlalu besar (maksimal ${IMPORT_MAX_TOTAL_BYTES / (1024 * 1024)} MB). Bagi file per periode.`,
    );
  }
  let result: ImportBundleResult;
  try {
    result = await importBundle({
      posyanduId: actor.posyandu_id,
      uploadedBy: actor.id,
      period,
      files: tidy,
      confirmImmediately: false,
    });
  } catch (e) {
    if (e instanceof DomainError) throw e;
    // Batas baris/kolom/sel dari parser adalah kesalahan input bidan,
    // bukan 500: sampaikan pesannya apa adanya.
    throw new DomainError(
      400,
      e instanceof Error ? e.message : "File impor tidak bisa diproses.",
    );
  }
  audit({
    posyandu_id: actor.posyandu_id,
    actor_type: "MIDWIFE",
    actor_id: actor.id,
    entity_type: "import_run",
    entity_id: result.importRunId,
    action: "IMPORT_UPLOADED",
    payload: {
      period,
      source,
      accepted: result.accepted,
      rejected: result.rejected,
      updated: result.updated,
      unchanged: result.unchanged,
      duplicates: result.duplicates,
      conflicts: result.conflicts,
      files: result.files,
      validation_blocked: result.validation.blocked,
      inserted: result.inserted,
    },
  });
  return getImportDetail(actor, result.importRunId);
}

/** Konfirmasi bidan atas impor — setelah ini snapshot boleh dipindai agen. Idempoten. */
export function confirmImportForBidan(
  actor: UserRow,
  importRunId: string,
): ImportRunDetail {
  const run = getImportRun(importRunId, actor.posyandu_id);
  if (!run) throw new DomainError(404, "Impor tidak ditemukan");
  if (CONFIRMED_STATUSES.includes(run.status)) return toImportDetail(run);
  if (!CONFIRMABLE_STATUSES.includes(run.status)) {
    throw new DomainError(
      409,
      `Impor berstatus ${run.status} tidak bisa dikonfirmasi`,
    );
  }
  // Threshold penolakan utuh: terlalu banyak baris buruk berarti file
  // ekspornya yang perlu direvisi — konfirmasi ditolak server.
  const threshold = evaluateImportThreshold(parseFilesMeta(run.files_meta));
  if (threshold.blocked) {
    throw new DomainError(409, threshold.reason ?? "Impor ditolak.");
  }
  markImportConfirmed(run.id, actor.id, nowIso());
  audit({
    posyandu_id: actor.posyandu_id,
    actor_type: "MIDWIFE",
    actor_id: actor.id,
    entity_type: "import_run",
    entity_id: run.id,
    action: "IMPORT_CONFIRMED",
    payload: {
      period: run.period_label,
      accepted: run.accepted_count,
      rejected: run.rejected_count,
      conflicts: parseFilesMeta(run.files_meta).reduce(
        (s, f) => s + f.conflicts,
        0,
      ),
    },
  });
  return getImportDetail(actor, run.id);
}
