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

/**
 * Impor terbaru satu posyandu berdasarkan waktu unggah — status apa pun.
 * Sengaja BUKAN prioritas CONFIRMED: guard agent/run dan panel impor
 * bidan harus melihat impor mentah terbaru, bukan yang lama terkonfirmasi.
 */
export function latestImportRun(posyanduId: string): ImportRunInput | null {
  return (
    (db
      .query(
        `SELECT * FROM import_runs WHERE posyandu_id = ? ORDER BY created_at DESC LIMIT 1`,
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
  filesMeta?: unknown,
): void {
  if (filesMeta !== undefined) {
    db.query(
      `UPDATE import_runs SET status = ?, accepted_count = ?, rejected_count = ?, files_meta = ?, updated_at = ? WHERE id = ?`,
    ).run(status, accepted, rejected, json(filesMeta), updatedAt, id);
  } else {
    db.query(
      `UPDATE import_runs SET status = ?, accepted_count = ?, rejected_count = ?, updated_at = ? WHERE id = ?`,
    ).run(status, accepted, rejected, updatedAt, id);
  }
}

export function getImportRun(
  id: string,
  posyanduId: string,
): ImportRunInput | null {
  return (
    (db
      .query(`SELECT * FROM import_runs WHERE id = ? AND posyandu_id = ?`)
      .get(id, posyanduId) as ImportRunInput | null) ?? null
  );
}

/**
 * Impor terkonfirmasi terbaru — satu-satunya yang boleh dipakai
 * `POST /api/agent/run`. Impor legacy berstatus IMPORTED (seed lama)
 * diperlakukan setara CONFIRMED.
 */
export function latestConfirmedImportRun(
  posyanduId: string,
): ImportRunInput | null {
  return (
    (db
      .query(
        `SELECT * FROM import_runs WHERE posyandu_id = ? AND status IN ('CONFIRMED', 'IMPORTED') ORDER BY created_at DESC LIMIT 1`,
      )
      .get(posyanduId) as ImportRunInput | null) ?? null
  );
}

/** Tandai impor terkonfirmasi bidan (Tahap 1): status + siapa/kapan. */
export function markImportConfirmed(
  id: string,
  userId: string,
  now: string,
): void {
  db.query(
    `UPDATE import_runs SET status = 'CONFIRMED', confirmed_by = ?, confirmed_at = ?, updated_at = ? WHERE id = ?`,
  ).run(userId, now, now, id);
}

export interface ImportRowVerdict {
  id: string;
  import_run_id: string;
  source_file: string;
  row_number: number;
  payload: string;
  verdict: "ACCEPTED" | "REJECTED";
  error_code: string | null;
  error_message: string | null;
  created_at: string;
}

/** Catat verdict satu baris CSV (halaman Validasi Impor membaca dari sini). */
export function insertImportRow(input: {
  id: string;
  import_run_id: string;
  source_file: string;
  row_number: number;
  payload: unknown;
  verdict: "ACCEPTED" | "REJECTED";
  error_code: string | null;
  error_message: string | null;
  created_at: string;
}): void {
  db.query(
    `INSERT INTO import_rows (id, import_run_id, source_file, row_number, payload, verdict, error_code, error_message, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    input.id,
    input.import_run_id,
    input.source_file,
    input.row_number,
    json(input.payload),
    input.verdict,
    input.error_code,
    input.error_message,
    input.created_at,
  );
}

/** Baris-baris tervalidasi satu file impor, terurut nomor baris, terpaginasi. */
export function listImportRows(
  importRunId: string,
  sourceFile: string,
  page: number,
  perPage: number,
): { rows: ImportRowVerdict[]; total: number } {
  const totalRow = db
    .query(
      `SELECT COUNT(*) AS n FROM import_rows WHERE import_run_id = ? AND source_file = ?`,
    )
    .get(importRunId, sourceFile) as { n: number };
  const total = totalRow.n;
  const safePage = Math.max(1, Math.floor(page) || 1);
  const safePerPage = Math.min(100, Math.max(1, Math.floor(perPage) || 25));
  const rows = db
    .query(
      `SELECT * FROM import_rows WHERE import_run_id = ? AND source_file = ?
       ORDER BY row_number ASC LIMIT ? OFFSET ?`,
    )
    .all(
      importRunId,
      sourceFile,
      safePerPage,
      (safePage - 1) * safePerPage,
    ) as ImportRowVerdict[];
  return { rows, total };
}

export interface ImportRowErrorRow {
  id: string;
  source_file: string;
  row_number: number;
  error_code: string;
  error_message: string;
  resolution_status: string;
  created_at: string;
}

/** Laporan baris ditolak satu impor, terurut file lalu nomor baris. */
export function listImportRowErrors(importRunId: string): ImportRowErrorRow[] {
  return db
    .query(
      `SELECT id, source_file, row_number, error_code, error_message, resolution_status, created_at
       FROM import_row_errors WHERE import_run_id = ? ORDER BY source_file, row_number`,
    )
    .all(importRunId) as ImportRowErrorRow[];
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
