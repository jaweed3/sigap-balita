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

