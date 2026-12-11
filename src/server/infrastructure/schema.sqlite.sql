-- Skema SQLite untuk demo lokal (Bun). Target produksi: db/schema.sql (PostgreSQL).
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS posyandus (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  village TEXT,
  puskesmas_name TEXT,
  timezone TEXT NOT NULL DEFAULT 'Asia/Jakarta',
  scan_config TEXT NOT NULL DEFAULT '{}',
  message_templates TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  posyandu_id TEXT NOT NULL REFERENCES posyandus(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('BIDAN','KADER')),
  display_name TEXT NOT NULL,
  username TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  phone_pseudonym TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (posyandu_id, username)
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS kader_assignments (
  id TEXT PRIMARY KEY,
  posyandu_id TEXT NOT NULL REFERENCES posyandus(id) ON DELETE CASCADE,
  kader_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rt_rw TEXT NOT NULL,
  dasawisma TEXT,
  is_primary INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (posyandu_id, kader_user_id, rt_rw, dasawisma)
);

CREATE TABLE IF NOT EXISTS children (
  id TEXT PRIMARY KEY,
  posyandu_id TEXT NOT NULL REFERENCES posyandus(id) ON DELETE CASCADE,
  child_alias TEXT NOT NULL,
  child_name TEXT NOT NULL,
  date_of_birth TEXT NOT NULL,
  sex TEXT NOT NULL CHECK (sex IN ('L','P')),
  mother_name TEXT,
  mother_phone TEXT,
  -- Field kesehatan OPSIONAL (issue #4): hanya diisi bila memang tercatat/diperiksa.
  health_history TEXT,
  allergies TEXT,
  blood_type TEXT CHECK (blood_type IS NULL OR blood_type IN ('A','B','AB','O')),
  pending_register_json TEXT,
  pending_register_at TEXT,
  rt_rw TEXT NOT NULL,
  dasawisma TEXT,
  has_kia_book INTEGER NOT NULL DEFAULT 0,
  birth_weight_kg REAL,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','MOVED','DECEASED')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (posyandu_id, child_alias)
);

CREATE TABLE IF NOT EXISTS import_runs (
  id TEXT PRIMARY KEY,
  posyandu_id TEXT NOT NULL REFERENCES posyandus(id) ON DELETE CASCADE,
  uploaded_by TEXT NOT NULL REFERENCES users(id),
  period_label TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'UPLOADED',
  files_meta TEXT NOT NULL DEFAULT '[]',
  accepted_count INTEGER NOT NULL DEFAULT 0,
  rejected_count INTEGER NOT NULL DEFAULT 0,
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
  verdict TEXT NOT NULL CHECK (verdict IN ('ACCEPTED','REJECTED')),
  error_code TEXT,
  error_message TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_import_rows_run_file ON import_rows(import_run_id, source_file, row_number);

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
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (child_id, antigen, due_date)
);

CREATE TABLE IF NOT EXISTS agent_runs (
  id TEXT PRIMARY KEY,
  posyandu_id TEXT NOT NULL REFERENCES posyandus(id) ON DELETE CASCADE,
  import_run_id TEXT REFERENCES import_runs(id) ON DELETE SET NULL,
  scan_cycle_id TEXT,
  triggered_by_type TEXT NOT NULL DEFAULT 'USER',
  triggered_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'QUEUED',
  mode TEXT,
  provider TEXT,
  model TEXT,
  input_summary TEXT NOT NULL DEFAULT '{}',
  output_summary TEXT NOT NULL DEFAULT '{}',
  error_message TEXT,
  started_at TEXT,
  finished_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS scan_cycles (
  id TEXT PRIMARY KEY,
  posyandu_id TEXT NOT NULL REFERENCES posyandus(id) ON DELETE CASCADE,
  import_run_id TEXT NOT NULL REFERENCES import_runs(id),
  agent_run_id TEXT REFERENCES agent_runs(id) ON DELETE SET NULL,
  period_label TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'DRAFT',
  summary TEXT NOT NULL DEFAULT '{}',
  approved_by TEXT REFERENCES users(id),
  approved_at TEXT,
  dispatched_at TEXT,
  closed_by TEXT REFERENCES users(id),
  closed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (import_run_id)
);

CREATE TABLE IF NOT EXISTS tool_calls (
  id TEXT PRIMARY KEY,
  agent_run_id TEXT NOT NULL REFERENCES agent_runs(id) ON DELETE CASCADE,
  step_no INTEGER NOT NULL,
  tool_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'STARTED',
  input_redacted TEXT NOT NULL DEFAULT '{}',
  output_summary TEXT NOT NULL DEFAULT '{}',
  duration_ms INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (agent_run_id, step_no)
);

CREATE TABLE IF NOT EXISTS visit_tasks (
  id TEXT PRIMARY KEY,
  posyandu_id TEXT NOT NULL REFERENCES posyandus(id) ON DELETE CASCADE,
  cycle_id TEXT NOT NULL REFERENCES scan_cycles(id) ON DELETE CASCADE,
  child_id TEXT NOT NULL REFERENCES children(id) ON DELETE CASCADE,
  assigned_kader_id TEXT NOT NULL REFERENCES users(id),
  reason_flags TEXT NOT NULL DEFAULT '[]',
  priority_score INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'DRAFT',
  postponement_reason TEXT,
  approved_by TEXT REFERENCES users(id),
  approved_at TEXT,
  assigned_at TEXT,
  started_at TEXT,
  completed_at TEXT,
  closed_by TEXT REFERENCES users(id),
  closed_at TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (cycle_id, child_id)
);
CREATE INDEX IF NOT EXISTS idx_tasks_kader_status ON visit_tasks(assigned_kader_id, status);
CREATE INDEX IF NOT EXISTS idx_tasks_cycle_status ON visit_tasks(cycle_id, status);

CREATE TABLE IF NOT EXISTS visit_outcomes (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL REFERENCES visit_tasks(id) ON DELETE CASCADE, -- boleh >1 upaya: kunjungan ulang RESCHEDULED mencatat outcome baru
  posyandu_id TEXT NOT NULL REFERENCES posyandus(id) ON DELETE CASCADE,
  reported_by TEXT NOT NULL REFERENCES users(id),
  outcome_code TEXT NOT NULL,
  notes TEXT,
  client_mutation_id TEXT NOT NULL UNIQUE,
  reported_at TEXT NOT NULL DEFAULT (datetime('now')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS referrals (
  id TEXT PRIMARY KEY,
  posyandu_id TEXT NOT NULL REFERENCES posyandus(id) ON DELETE CASCADE,
  cycle_id TEXT REFERENCES scan_cycles(id) ON DELETE SET NULL,
  child_id TEXT NOT NULL REFERENCES children(id) ON DELETE CASCADE,
  source_task_id TEXT REFERENCES visit_tasks(id) ON DELETE SET NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'DRAFT',
  decided_by TEXT REFERENCES users(id),
  decided_at TEXT,
  sent_at TEXT,
  resolution_notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  posyandu_id TEXT NOT NULL REFERENCES posyandus(id) ON DELETE CASCADE,
  task_id TEXT REFERENCES visit_tasks(id) ON DELETE CASCADE,
  referral_id TEXT REFERENCES referrals(id) ON DELETE CASCADE,
  recipient_type TEXT NOT NULL CHECK (recipient_type IN ('KADER','PARENT')),
  recipient_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  recipient_pseudonym TEXT,
  channel TEXT NOT NULL DEFAULT 'SIMULATED_WHATSAPP',
  template_code TEXT NOT NULL,
  rendered_body TEXT,
  status TEXT NOT NULL DEFAULT 'QUEUED',
  idempotency_key TEXT NOT NULL UNIQUE,
  reply_code TEXT,
  sent_at TEXT,
  reply_at TEXT,
  reply_body TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Dedupe pesan WA masuk: Baileys/socket bisa redeliver event yang sama;
-- tanpa ini satu balasan ibu bisa tercatat & dibalas berkali-kali.
CREATE TABLE IF NOT EXISTS wa_inbound (
  message_id TEXT PRIMARY KEY,
  posyandu_id TEXT,
  phone TEXT NOT NULL,
  body TEXT NOT NULL,
  task_id TEXT,
  intent TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Memori percakapan bot WA per nomor ibu: balita yang sedang dipilih
-- (ibu dengan lebih dari satu balita memilih lewat nomor urut).
CREATE TABLE IF NOT EXISTS wa_conversations (
  phone TEXT PRIMARY KEY,
  posyandu_id TEXT,
  child_id TEXT,
  draft_json TEXT,
  forward_greeted_at TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  posyandu_id TEXT REFERENCES posyandus(id) ON DELETE CASCADE,
  actor_type TEXT NOT NULL,
  actor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  action TEXT NOT NULL,
  tool_name TEXT,
  payload_snapshot TEXT NOT NULL DEFAULT '{}',
  decision_reason TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_logs(entity_type, entity_id);
