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
  reminder_draft TEXT,
  reminder_follow_up_reason TEXT,
  reminder_draft_status TEXT,
  reminder_draft_source TEXT,
  reminder_draft_edited_by TEXT,
  reminder_draft_edited_at TEXT,
  reminder_rejected_reason TEXT,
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
  absence_reason TEXT,
  promised_date TEXT,
  weight_kg REAL,
  client_mutation_id TEXT NOT NULL UNIQUE,
  reported_at TEXT NOT NULL DEFAULT (datetime('now')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

