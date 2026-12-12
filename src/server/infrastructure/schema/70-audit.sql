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
