import { db, json } from "../infrastructure/db";

export interface ImportRunInput {
  id: string;
  posyandu_id: string;
  uploaded_by: string;
  period_label: string;
  status: string;
  files_meta: unknown;
  accepted_count: number;
  rejected_count: number;
  confirmed_by: string | null;
  confirmed_at: string | null;
  created_at: string;
  updated_at: string;
}

export function insertImportRun(r: ImportRunInput): void {
  db.query(
    `INSERT INTO import_runs (id, posyandu_id, uploaded_by, period_label, status, files_meta, accepted_count, rejected_count, confirmed_by, confirmed_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    r.id,
    r.posyandu_id,
    r.uploaded_by,
    r.period_label,
    r.status,
    json(r.files_meta),
    r.accepted_count,
    r.rejected_count,
    r.confirmed_by,
    r.confirmed_at,
    r.created_at,
    r.updated_at,
  );
}

/** Impor terbaru satu posyandu (dipakai endpoint "jalankan agen" on-demand). */
export function latestImportRun(posyanduId: string): ImportRunInput | null {
  return (
    (db
      .query(
        `SELECT * FROM import_runs WHERE posyandu_id = ? ORDER BY (status = 'CONFIRMED') DESC, created_at DESC LIMIT 1`,
      )
      .get(posyanduId) as ImportRunInput | null) ?? null
  );
}

/**
 * Baris impor turunan untuk menjalankan ulang agen atas data yang sama.
 * scan_cycles.import_run_id unik (satu siklus per impor), jadi run baru
 * mendapat import_run sendiri dengan metadata rerun_of sebagai jejak asal.
 */
export function createRerunImportRun(input: {
  id: string;
  posyanduId: string;
  uploadedBy: string;
  period: string;
  source: ImportRunInput;
  now: string;
}): string {
  insertImportRun({
    id: input.id,
    posyandu_id: input.posyanduId,
    uploaded_by: input.uploadedBy,
    period_label: input.period,
    status: "CONFIRMED",
    files_meta: { rerun_of: input.source.id },
    accepted_count: input.source.accepted_count,
    rejected_count: input.source.rejected_count,
    confirmed_by: input.uploadedBy,
    confirmed_at: input.now,
    created_at: input.now,
    updated_at: input.now,
  });
  return input.id;
}

export function updateImportRunResult(
  id: string,
  status: string,
  accepted: number,
  rejected: number,
  updatedAt: string,
): void {
  db.query(
    `UPDATE import_runs SET status = ?, accepted_count = ?, rejected_count = ?, updated_at = ? WHERE id = ?`,
  ).run(status, accepted, rejected, updatedAt, id);
}

export function insertImportRowError(input: {
  id: string;
  import_run_id: string;
  source_file: string;
  row_number: number;
  raw_payload: unknown;
  error_code: string;
  error_message: string;
  created_at: string;
}): void {
  db.query(
    `INSERT INTO import_row_errors (id, import_run_id, source_file, row_number, raw_payload, error_code, error_message, resolution_status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'OPEN', ?)`,
  ).run(
    input.id,
    input.import_run_id,
    input.source_file,
    input.row_number,
    json(input.raw_payload),
    input.error_code,
    input.error_message,
    input.created_at,
  );
}
