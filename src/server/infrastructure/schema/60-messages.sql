CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  posyandu_id TEXT NOT NULL REFERENCES posyandus(id) ON DELETE CASCADE,
  task_id TEXT REFERENCES visit_tasks(id) ON DELETE CASCADE,
  referral_id TEXT REFERENCES referrals(id) ON DELETE CASCADE,
  recipient_type TEXT NOT NULL CHECK (recipient_type IN ('KADER','PARENT')),
  recipient_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  recipient_pseudonym TEXT,
  recipient_phone TEXT,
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

