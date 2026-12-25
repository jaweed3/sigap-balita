import { evaluateImportThreshold } from "@server/modules/imports/domain/importValidation";
import {
  getImportRun,
  latestImportRun,
  listImportRowErrors,
  listImportRows,
  listImportRuns,
  type ImportRunInput,
  type ImportVerdict,
} from "@server/modules/imports/repository/imports";
import type { UserRow } from "@server/modules/users/repository/users";
import { DomainError } from "@server/modules/shared/service/workflowService";
import {
  IMPORT_FILES,
  type ImportFileName,
  type ImportFileReport,
  type ImportRunDetail,
  type ImportRowsResult,
} from "@server/modules/imports/service/importApi/types";

export function parseFilesMeta(raw: unknown): ImportFileReport[] {
  let parsed: unknown = raw;
  if (typeof raw === "string") {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter(
      (f): f is Record<string, unknown> =>
        !!f && typeof f === "object" && "file" in f,
    )
    .map((f) => ({
      file: String(f.file),
      accepted: typeof f.accepted === "number" ? f.accepted : 0,
      rejected: typeof f.rejected === "number" ? f.rejected : 0,
      unchanged: typeof f.unchanged === "number" ? f.unchanged : 0,
      updated: typeof f.updated === "number" ? f.updated : 0,
      duplicates: typeof f.duplicates === "number" ? f.duplicates : 0,
      conflicts: typeof f.conflicts === "number" ? f.conflicts : 0,
    }));
}

export function toImportDetail(run: ImportRunInput): ImportRunDetail {
  const files = parseFilesMeta(run.files_meta);
  return {
    importRun: {
      id: run.id,
      period_label: run.period_label,
      status: run.status,
      accepted_count: run.accepted_count,
      rejected_count: run.rejected_count,
      unchanged_count: files.reduce((s, f) => s + f.unchanged, 0),
      updated_count: files.reduce((s, f) => s + f.updated, 0),
      duplicates_count: files.reduce((s, f) => s + f.duplicates, 0),
      conflicts_count: files.reduce((s, f) => s + f.conflicts, 0),
      confirmed_by: run.confirmed_by,
      confirmed_at: run.confirmed_at,
      created_at: run.created_at,
      files,
    },
    errors: listImportRowErrors(run.id),
    validation: evaluateImportThreshold(files),
  };
}

/** Baris-baris satu file impor beserta verdict per baris (halaman Validasi Impor). */
export function getImportRows(
  actor: UserRow,
  importRunId: string,
  file: string,
  page: number,
  perPage: number,
  verdict?: ImportVerdict,
): ImportRowsResult {
  const run = getImportRun(importRunId, actor.posyandu_id);
  if (!run) throw new DomainError(404, "Impor tidak ditemukan");
  if (!(IMPORT_FILES as readonly string[]).includes(file)) {
    throw new DomainError(
      400,
      "File tidak dikenal — pilihan: children.csv, measurements.csv, immunizations.csv",
    );
  }
  const safePerPage = Math.min(100, Math.max(1, Math.floor(perPage) || 25));
  const requestedPage = Math.max(1, Math.floor(page) || 1);
  const first = listImportRows(
    run.id,
    file,
    requestedPage,
    safePerPage,
    verdict,
  );
  const total = first.total;
  const totalPages = Math.max(1, Math.ceil(total / safePerPage));
  const safePage = Math.min(requestedPage, totalPages);
  const rows =
    safePage === requestedPage
      ? first.rows
      : listImportRows(run.id, file, safePage, safePerPage, verdict).rows;
  return {
    file: file as ImportFileName,
    rows: rows.map((r) => {
      let payload: Record<string, string> = {};
      try {
        const parsed: unknown = JSON.parse(r.payload);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          payload = parsed as Record<string, string>;
        }
      } catch {
        payload = {};
      }
      return {
        id: r.id,
        row_number: r.row_number,
        payload,
        verdict: r.verdict,
        error_code: r.error_code,
        error_message: r.error_message,
      };
    }),
    page: safePage,
    perPage: safePerPage,
    totalPages,
    total,
    from: total === 0 ? 0 : (safePage - 1) * safePerPage + 1,
    to: Math.min(total, safePage * safePerPage),
  };
}

/** Daftar impor satu posyandu, terbaru dulu — isi popup Riwayat Impor. */
export function listImportDetails(
  actor: UserRow,
  limit = 10,
): ImportRunDetail[] {
  return listImportRuns(actor.posyandu_id, limit).map(toImportDetail);
}

/** Impor terbaru satu posyandu untuk panel impor bidan (null bila belum ada). */
export function getLatestImportDetail(actor: UserRow): ImportRunDetail | null {
  const run = latestImportRun(actor.posyandu_id);
  return run ? toImportDetail(run) : null;
}

export function getImportDetail(
  actor: UserRow,
  importRunId: string,
): ImportRunDetail {
  const run = getImportRun(importRunId, actor.posyandu_id);
  if (!run) throw new DomainError(404, "Impor tidak ditemukan");
  return toImportDetail(run);
}
