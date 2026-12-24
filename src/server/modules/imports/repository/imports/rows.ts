import { db, json } from "@server/infrastructure/db";

export type ImportVerdict = "ACCEPTED" | "REJECTED" | "DUPLICATE";

export interface ImportRowVerdict {
  id: string;
  import_run_id: string;
  source_file: string;
  row_number: number;
  payload: string;
  verdict: ImportVerdict;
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
  verdict: ImportVerdict;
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
  verdict?: ImportVerdict,
): { rows: ImportRowVerdict[]; total: number } {
  const filter = verdict ? " AND verdict = ?" : "";
  const filterArgs = verdict ? [verdict] : [];
  const totalRow = db
    .query(
      `SELECT COUNT(*) AS n FROM import_rows
       WHERE import_run_id = ? AND source_file = ?${filter}`,
    )
    .get(importRunId, sourceFile, ...filterArgs) as { n: number };
  const total = totalRow.n;
  const safePage = Math.max(1, Math.floor(page) || 1);
  const safePerPage = Math.min(100, Math.max(1, Math.floor(perPage) || 25));
  const rows = db
    .query(
      `SELECT * FROM import_rows
       WHERE import_run_id = ? AND source_file = ?${filter}
       ORDER BY row_number ASC LIMIT ? OFFSET ?`,
    )
    .all(
      importRunId,
      sourceFile,
      ...filterArgs,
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

/** Satu baris impor berdasarkan id (untuk perbaikan baris di Validasi Impor). */
export function getImportRowById(id: string): ImportRowVerdict | null {
  return (
    (db
      .query(`SELECT * FROM import_rows WHERE id = ?`)
      .get(id) as ImportRowVerdict | null) ?? null
  );
}

/** Semua baris satu impor terurut file lalu nomor baris (rekonstruksi sesudah perbaikan). */
export function listAllImportRows(importRunId: string): ImportRowVerdict[] {
  return db
    .query(
      `SELECT * FROM import_rows WHERE import_run_id = ?
       ORDER BY source_file ASC, row_number ASC`,
    )
    .all(importRunId) as ImportRowVerdict[];
}

/** Perbarui payload + verdict satu baris sesudah bidan memperbaikinya. */
export function updateImportRowVerdict(input: {
  id: string;
  payload: unknown;
  verdict: ImportVerdict;
  error_code: string | null;
  error_message: string | null;
}): void {
  db.query(
    `UPDATE import_rows SET payload = ?, verdict = ?, error_code = ?, error_message = ? WHERE id = ?`,
  ).run(
    json(input.payload),
    input.verdict,
    input.error_code,
    input.error_message,
    input.id,
  );
}

/** Hapus catatan error lama satu baris impor (diganti verdict terbaru sesudah perbaikan). */
export function clearImportRowErrors(
  importRunId: string,
  sourceFile: string,
  rowNumber: number,
): void {
  db.query(
    `DELETE FROM import_row_errors WHERE import_run_id = ? AND source_file = ? AND row_number = ?`,
  ).run(importRunId, sourceFile, rowNumber);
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
