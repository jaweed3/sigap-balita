import Papa from "papaparse";
import type { ImportCsvKind } from "../../domain/importNormalize";
import { getImportRun, listAllImportRows } from "../../repositories/imports";
import type { UserRow } from "../../repositories/users";
import { DomainError } from "../workflowService";
import { csvFormulaSafe } from "../../domain/cycleExport";
import { FILE_KIND, parseRowPayload } from "./applyRows";

const FALLBACK_COLUMNS: Record<ImportCsvKind, string[]> = {
  children: [
    "child_alias",
    "child_name",
    "date_of_birth",
    "sex",
    "mother_name",
    "mother_phone",
    "rt_rw",
    "dasawisma",
    "has_kia_book",
    "birth_weight_kg",
  ],
  measurements: [
    "child_alias",
    "period",
    "measured_date",
    "weight_kg",
    "height_cm",
    "source",
    "status_marker_from_source",
  ],
  immunizations: [
    "child_alias",
    "antigen",
    "dose_status",
    "date_given",
    "due_date",
    "place",
  ],
};

/** CSV baris REJECTED satu file impor — untuk diperbaiki bidan di spreadsheet lalu diunggah ulang. */
export function exportRejectedRowsCsv(
  actor: UserRow,
  importRunId: string,
  file: string,
): string {
  const run = getImportRun(importRunId, actor.posyandu_id);
  if (!run) throw new DomainError(404, "Impor tidak ditemukan");
  const kind = FILE_KIND[file];
  if (!kind) {
    throw new DomainError(
      400,
      "File tidak dikenal — pilihan: children.csv, measurements.csv, immunizations.csv",
    );
  }
  const rejected = listAllImportRows(run.id).filter(
    (r) => r.source_file === file && r.verdict === "REJECTED",
  );
  const payloads = rejected.map((r) => parseRowPayload(r.payload));
  const columns: string[] = [];
  for (const p of payloads) {
    for (const k of Object.keys(p)) {
      if (!columns.includes(k)) columns.push(k);
    }
  }
  const finalColumns = columns.length > 0 ? columns : FALLBACK_COLUMNS[kind];
  // Payload baris impor adalah teks tidak tepercaya: netralkan formula
  // injection agar aman dibuka bidan di spreadsheet.
  const safePayloads = payloads.map((p) =>
    Object.fromEntries(
      Object.entries(p).map(([k, v]) => [k, csvFormulaSafe(v)]),
    ),
  );
  return Papa.unparse(safePayloads, { columns: finalColumns });
}
