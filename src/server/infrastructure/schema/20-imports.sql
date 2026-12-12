CREATE TABLE IF NOT EXISTS import_runs (
  id TEXT PRIMARY KEY,
  posyandu_id TEXT NOT NULL REFERENCES posyandus(id) ON DELETE CASCADE,
  uploaded_by TEXT NOT NULL REFERENCES users(id),
  period_label TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'UPLOADED',
  files_meta TEXT NOT NULL DEFAULT '[]',
  accepted_count INTEGER NOT NULL DEFAULT 0,
  rejected_count INTEGER NOT NULL DEFAULT 0,
  inserted INTEGER NOT NULL DEFAULT 0,
  confirmed_by TEXT REFERENCES users(id),
  confirmed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS import_row_errors (
  id TEXT PRIMARY KEY,
  import_run_id TEXT NOT NULL REFERENCES import_runs(id) ON DELETE CASCADE,
  source_file TEXT NOT NULL,
  row_number INTEGER NOT NULL,
  raw_payload TEXT NOT NULL DEFAULT '{}',
  error_code TEXT NOT NULL,
  error_message TEXT NOT NULL,
  resolution_status TEXT NOT NULL DEFAULT 'OPEN',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Verdict per baris impor untuk halaman Validasi Impor: semua baris yang
-- dicek (diterima maupun ditolak) beserta payload aslinya, supaya bidan
-- bisa memeriksa baris per baris sesudah unggah tanpa menebak-nebak.
CREATE TABLE IF NOT EXISTS import_rows (
  id TEXT PRIMARY KEY,
  import_run_id TEXT NOT NULL REFERENCES import_runs(id) ON DELETE CASCADE,
  source_file TEXT NOT NULL,
  row_number INTEGER NOT NULL,
  payload TEXT NOT NULL DEFAULT '{}',
  verdict TEXT NOT NULL CHECK (verdict IN ('ACCEPTED','REJECTED','DUPLICATE')),
  error_code TEXT,
  error_message TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_import_rows_run_file ON import_rows(import_run_id, source_file, row_number);

