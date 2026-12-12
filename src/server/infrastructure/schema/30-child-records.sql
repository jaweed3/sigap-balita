CREATE TABLE IF NOT EXISTS measurements (
  id TEXT PRIMARY KEY,
  posyandu_id TEXT NOT NULL REFERENCES posyandus(id) ON DELETE CASCADE,
  child_id TEXT NOT NULL REFERENCES children(id) ON DELETE CASCADE,
  import_run_id TEXT REFERENCES import_runs(id) ON DELETE SET NULL,
  measured_date TEXT NOT NULL,
  period_label TEXT NOT NULL,
  weight_kg REAL NOT NULL,
  height_cm REAL,
  source TEXT NOT NULL DEFAULT 'POSYANDU',
  status_marker_from_source TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (child_id, measured_date, source)
);
CREATE INDEX IF NOT EXISTS idx_measurements_child_date ON measurements(child_id, measured_date DESC);
CREATE INDEX IF NOT EXISTS idx_measurements_period ON measurements(posyandu_id, period_label);

CREATE TABLE IF NOT EXISTS immunizations (
  id TEXT PRIMARY KEY,
  posyandu_id TEXT NOT NULL REFERENCES posyandus(id) ON DELETE CASCADE,
  child_id TEXT NOT NULL REFERENCES children(id) ON DELETE CASCADE,
  import_run_id TEXT REFERENCES import_runs(id) ON DELETE SET NULL,
  antigen TEXT NOT NULL,
  dose_status TEXT NOT NULL CHECK (dose_status IN ('GIVEN','DUE','MISSED')),
  date_given TEXT,
  due_date TEXT,
  place TEXT,
  -- Provenans edit manual bidan (UJI-02): baris MANUAL tidak ditimpa impor.
  source TEXT NOT NULL DEFAULT 'IMPORT',
  edited_by_user_id TEXT REFERENCES users(id),
  edited_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (child_id, antigen, due_date)
);

