import { audit } from "../repositories/audit";
import {
  getImportRun,
  latestImportRun,
  listImportRowErrors,
  markImportConfirmed,
  type ImportRowErrorRow,
  type ImportRunInput,
} from "../repositories/imports";
import type { UserRow } from "../repositories/users";
import { nowIso } from "../infrastructure/db";
import { isValidPeriodLabel } from "../domain/importValidation";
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
      files: parseFilesMeta(run.files_meta),
    },
    errors: listImportRowErrors(run.id),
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
    childrenCsv: string;
    measurementsCsv: string;
    immunizationsCsv: string;
  },
): Promise<ImportRunDetail> {
  const period = input.period.trim();
  if (!isValidPeriodLabel(period)) {
    throw new DomainError(400, "Format periode tidak valid. Contoh: 2026-12");
  }
  for (const [label, text] of [
    ["children.csv", input.childrenCsv],
    ["measurements.csv", input.measurementsCsv],
    ["immunizations.csv", input.immunizationsCsv],
  ] as const) {
    if (!text.trim()) {
      throw new DomainError(
        400,
        `File ${label} kosong — pilih file CSV yang berisi data`,
      );
    }
  }
  const result = await importBundle({
    posyanduId: actor.posyandu_id,
    uploadedBy: actor.id,
    period,
    files: {
      childrenCsv: input.childrenCsv,
      measurementsCsv: input.measurementsCsv,
      immunizationsCsv: input.immunizationsCsv,
    },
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
      accepted: result.accepted,
      rejected: result.rejected,
      files: result.files,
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
