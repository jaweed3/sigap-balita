import { audit } from "../repositories/audit";
import {
  getImportRun,
  latestImportRun,
  listImportRows,
  listImportRowErrors,
  markImportConfirmed,
  type ImportRowErrorRow,
  type ImportRunInput,
} from "../repositories/imports";
import type { UserRow } from "../repositories/users";
import { nowIso } from "../infrastructure/db";
import {
  evaluateImportThreshold,
  isValidPeriodLabel,
  type ImportThresholdResult,
} from "../domain/importValidation";
import { wideRegisterToTidy } from "../domain/registerWide";
import { importBundle, type ImportFileStat } from "./importService";
import { DomainError } from "./workflowService";

export interface ImportFileReport extends ImportFileStat {
  file: string;
}

export interface ImportRunSummary {
  id: string;
  period_label: string;
  status: string;
  accepted_count: number;
  rejected_count: number;
  confirmed_by: string | null;
  confirmed_at: string | null;
  created_at: string;
  files: ImportFileReport[];
}

export interface ImportRunDetail {
  importRun: ImportRunSummary;
  errors: ImportRowErrorRow[];
  /** Hasil evaluasi threshold penolakan utuh (halaman Validasi Impor). */
  validation: ImportThresholdResult;
}

export const IMPORT_FILES = [
  "children.csv",
  "measurements.csv",
  "immunizations.csv",
] as const;
export type ImportFileName = (typeof IMPORT_FILES)[number];

export interface ImportRowView {
  row_number: number;
  payload: Record<string, string>;
  verdict: "ACCEPTED" | "REJECTED";
  error_code: string | null;
  error_message: string | null;
}

export interface ImportRowsResult {
  file: ImportFileName;
  rows: ImportRowView[];
  page: number;
  perPage: number;
  totalPages: number;
  total: number;
  from: number;
  to: number;
}

const CONFIRMABLE_STATUSES = ["UPLOADED", "NEEDS_ATTENTION"];
const CONFIRMED_STATUSES = ["CONFIRMED", "IMPORTED"];

function parseFilesMeta(raw: unknown): ImportFileReport[] {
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
    }));
}

function toImportDetail(run: ImportRunInput): ImportRunDetail {
  const files = parseFilesMeta(run.files_meta);
  return {
    importRun: {
      id: run.id,
      period_label: run.period_label,
      status: run.status,
      accepted_count: run.accepted_count,
      rejected_count: run.rejected_count,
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
  const first = listImportRows(run.id, file, requestedPage, safePerPage);
  const total = first.total;
  const totalPages = Math.max(1, Math.ceil(total / safePerPage));
  const safePage = Math.min(requestedPage, totalPages);
  const rows =
    safePage === requestedPage
      ? first.rows
      : listImportRows(run.id, file, safePage, safePerPage).rows;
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

/**
 * Unggah bundle CSV oleh bidan (Tahap 1): validasi per baris selesai di
 * `importBundle` dengan status UPLOADED/NEEDS_ATTENTION — data belum
 * dipakai agen sebelum bidan menekan konfirmasi.
 */
export async function uploadImportForBidan(
  actor: UserRow,
  input: {
    period: string;
    /** Mode 1 file: register lebar gaya Format 2 — dipecah server menjadi tidy. */
    registerCsv?: string;
    /** Mode 3 file: ekspor tidy terpisah per sumber sistem. */
    childrenCsv?: string;
    measurementsCsv?: string;
    immunizationsCsv?: string;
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
  if (input.registerCsv?.trim()) {
    try {
      tidy = wideRegisterToTidy(input.registerCsv);
    } catch (e) {
      throw new DomainError(
        400,
        e instanceof Error ? e.message : "File register tidak bisa dibaca.",
      );
    }
    source = "register-1-file";
  } else {
    for (const [label, text] of [
      ["children.csv", input.childrenCsv],
      ["measurements.csv", input.measurementsCsv],
      ["immunizations.csv", input.immunizationsCsv],
    ] as const) {
      if (!text?.trim()) {
        throw new DomainError(
          400,
          `File ${label} kosong — pilih 1 file register, atau ketiga file terpisah yang berisi data`,
        );
      }
    }
    tidy = {
      childrenCsv: input.childrenCsv as string,
      measurementsCsv: input.measurementsCsv as string,
      immunizationsCsv: input.immunizationsCsv as string,
    };
    source = "tiga-file";
  }
  const result = await importBundle({
    posyanduId: actor.posyandu_id,
    uploadedBy: actor.id,
    period,
    files: tidy,
    confirmImmediately: false,
  });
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
    },
  });
  return getImportDetail(actor, run.id);
}
