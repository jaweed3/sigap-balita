import {
  evaluateImportThreshold,
  type ImportFileCounts,
} from "@server/modules/imports/domain/importValidation";
import { listAllImportRows } from "@server/modules/imports/repository/imports";
import {
  IMPORT_FILES,
  type ImportFileReport,
} from "@server/modules/imports/service/importApi/types";

/** Hitung ulang files_meta + total dari verdict tersimpan semua baris impor. */
export function recountImportRun(importRunId: string): {
  meta: ImportFileReport[];
  accepted: number;
  rejected: number;
} {
  const rows = listAllImportRows(importRunId);
  const meta: ImportFileReport[] = IMPORT_FILES.map((file) => {
    const inFile = rows.filter((r) => r.source_file === file);
    const acceptedRows = inFile.filter((r) => r.verdict === "ACCEPTED");
    return {
      file,
      accepted: acceptedRows.length,
      rejected: inFile.filter((r) => r.verdict === "REJECTED").length,
      unchanged: acceptedRows.filter((r) => r.error_code === "UNCHANGED")
        .length,
      updated: acceptedRows.filter((r) => r.error_code === "UPDATED").length,
      duplicates: inFile.filter((r) => r.verdict === "DUPLICATE").length,
      conflicts: acceptedRows.filter((r) => r.error_code === "CONFLICT_MANUAL")
        .length,
    };
  });
  return {
    meta,
    accepted: meta.reduce((s, f) => s + f.accepted, 0),
    rejected: meta.reduce((s, f) => s + f.rejected, 0),
  };
}

export function statusForCounts(meta: ImportFileCounts[]): string {
  if (evaluateImportThreshold(meta).blocked) return "NEEDS_ATTENTION";
  const rejected = meta.reduce((s, f) => s + f.rejected, 0);
  return rejected > 0 ? "NEEDS_ATTENTION" : "UPLOADED";
}
