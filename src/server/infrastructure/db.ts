import { Database } from "bun:sqlite";
import { mkdirSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";

const dbPath = process.env.DATABASE_PATH ?? "data/app.db";
mkdirSync(dirname(dbPath), { recursive: true });

export const db = new Database(dbPath, { create: true });
db.exec("PRAGMA foreign_keys = ON;");
// WAL + busy timeout (UNIDA-510): baca tidak memblokir tulis dan
// penulis bersamaan menunggu, bukan langsung SQLITE_BUSY.
db.exec("PRAGMA journal_mode = WAL;");
db.exec("PRAGMA busy_timeout = 5000;");
db.exec("PRAGMA synchronous = NORMAL;");
const schemaDir = join(import.meta.dir, "schema");
const schemaSql = readdirSync(schemaDir)
  .filter((name) => name.endsWith(".sql"))
  .sort()
  .map((name) => readFileSync(join(schemaDir, name), "utf8"))
  .join("\n");
db.exec(schemaSql);

// Migrasi aditif untuk DB yang sudah terisi sebelum kolom ini ada:
// CREATE TABLE IF NOT EXISTS tidak menambah kolom ke tabel existing.
const userCols = db.query(`PRAGMA table_info(users)`).all() as {
  name: string;
}[];
if (
  userCols.length > 0 &&
  !userCols.some((c) => c.name === "must_change_password")
) {
  db.exec(
    `ALTER TABLE users ADD COLUMN must_change_password INTEGER NOT NULL DEFAULT 0`,
  );
}
// Workspace demo vs asli: posyandus.kind + users.email/is_demo. DB lama
// yang sudah terisi seed demo (ID posyandu seed deterministik) ditandai
// sebagai workspace demo — data asli pertama dibuat lewat bootstrap admin,
// tidak pernah dari seed ini.
const posyanduCols = db.query(`PRAGMA table_info(posyandus)`).all() as {
  name: string;
}[];
if (posyanduCols.length > 0 && !posyanduCols.some((c) => c.name === "kind")) {
  db.exec(`ALTER TABLE posyandus ADD COLUMN kind TEXT NOT NULL DEFAULT 'real'`);
}
if (!userCols.some((c) => c.name === "email")) {
  db.exec(`ALTER TABLE users ADD COLUMN email TEXT`);
}
if (!userCols.some((c) => c.name === "is_demo")) {
  db.exec(`ALTER TABLE users ADD COLUMN is_demo INTEGER NOT NULL DEFAULT 0`);
}
db.exec(
  `UPDATE posyandus SET kind = 'demo' WHERE id = '11111111-1111-4111-8111-111111111111'`,
);
db.exec(
  `UPDATE users SET is_demo = 1 WHERE posyandu_id = '11111111-1111-4111-8111-111111111111'`,
);
db.exec(
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_lower ON users(lower(email)) WHERE email IS NOT NULL`,
);
// Sesi: token plaintext diganti hash SHA-256 (token_hash). Sesi lama sengaja
// tidak dimigrasikan — semua pengguna login ulang sekali saat deploy ini.
const sessionCols = db.query(`PRAGMA table_info(sessions)`).all() as {
  name: string;
}[];
if (
  sessionCols.some((c) => c.name === "token") &&
  !sessionCols.some((c) => c.name === "token_hash")
) {
  db.exec(`PRAGMA foreign_keys = OFF`);
  db.exec(`
    BEGIN;
    CREATE TABLE sessions_v2 (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL,
      last_seen_at TEXT NOT NULL,
      expires_at TEXT NOT NULL
    );
    DROP TABLE sessions;
    ALTER TABLE sessions_v2 RENAME TO sessions;
    COMMIT;
  `);
  db.exec(`PRAGMA foreign_keys = ON`);
}
// Sesi: last_seen_at untuk idle timeout; baris lama di-backfill dari created_at.
const sessionColsAfter = db.query(`PRAGMA table_info(sessions)`).all() as {
  name: string;
}[];
if (
  sessionColsAfter.length > 0 &&
  !sessionColsAfter.some((c) => c.name === "last_seen_at")
) {
  db.exec(
    `ALTER TABLE sessions ADD COLUMN last_seen_at TEXT NOT NULL DEFAULT ''`,
  );
  db.exec(
    `UPDATE sessions SET last_seen_at = created_at WHERE last_seen_at = ''`,
  );
}
db.exec(
  `CREATE INDEX IF NOT EXISTS idx_sessions_user_expires ON sessions(user_id, expires_at)`,
);
const childCols = db.query(`PRAGMA table_info(children)`).all() as {
  name: string;
}[];
if (!childCols.some((c) => c.name === "mother_phone")) {
  db.exec(`ALTER TABLE children ADD COLUMN mother_phone TEXT`);
}
if (!childCols.some((c) => c.name === "pending_register_json")) {
  db.exec(`ALTER TABLE children ADD COLUMN pending_register_json TEXT`);
  db.exec(`ALTER TABLE children ADD COLUMN pending_register_at TEXT`);
}
// Field kesehatan opsional (issue #4)
for (const col of ["health_history", "allergies", "blood_type"]) {
  if (!childCols.some((c) => c.name === col)) {
    db.exec(`ALTER TABLE children ADD COLUMN ${col} TEXT`);
  }
}
const convCols = db.query(`PRAGMA table_info(wa_conversations)`).all() as {
  name: string;
}[];
if (convCols.length > 0 && !convCols.some((c) => c.name === "draft_json")) {
  db.exec(`ALTER TABLE wa_conversations ADD COLUMN draft_json TEXT`);
}
if (
  convCols.length > 0 &&
  !convCols.some((c) => c.name === "forward_greeted_at")
) {
  db.exec(`ALTER TABLE wa_conversations ADD COLUMN forward_greeted_at TEXT`);
}
const msgCols = db.query(`PRAGMA table_info(messages)`).all() as {
  name: string;
}[];
if (msgCols.length > 0 && !msgCols.some((c) => c.name === "reply_body")) {
  db.exec(`ALTER TABLE messages ADD COLUMN reply_body TEXT`);
}
// Outbox WA: nomor penerima pesan QUEUED_NOT_SENT agar bisa di-flush
// saat koneksi pulih (UNIDA-497). Dikosongkan lagi sesudah terkirim.
if (msgCols.length > 0 && !msgCols.some((c) => c.name === "recipient_phone")) {
  db.exec(`ALTER TABLE messages ADD COLUMN recipient_phone TEXT`);
}
// Kunjungan ulang tugas RESCHEDULED mencatat outcome kedua — lepas UNIQUE(task_id)
// dari skema lama (MVP: 1 outcome final) dengan membangun ulang tabel, data dipertahankan.
const outcomeDef = db
  .query(
    `SELECT sql FROM sqlite_master WHERE type='table' AND name='visit_outcomes'`,
  )
  .get() as { sql?: string } | null;
if (
  outcomeDef?.sql &&
  /task_id\s+TEXT\s+NOT\s+NULL\s+UNIQUE/i.test(outcomeDef.sql)
) {
  db.exec(`PRAGMA foreign_keys = OFF`);
  db.exec(`
    BEGIN;
    CREATE TABLE visit_outcomes_v2 (
      id TEXT PRIMARY KEY,
      task_id TEXT NOT NULL REFERENCES visit_tasks(id) ON DELETE CASCADE,
      posyandu_id TEXT NOT NULL REFERENCES posyandus(id) ON DELETE CASCADE,
      reported_by TEXT NOT NULL REFERENCES users(id),
      outcome_code TEXT NOT NULL,
      notes TEXT,
      client_mutation_id TEXT NOT NULL UNIQUE,
      reported_at TEXT NOT NULL DEFAULT (datetime('now')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    INSERT INTO visit_outcomes_v2 (id, task_id, posyandu_id, reported_by, outcome_code, notes, client_mutation_id, reported_at, created_at)
      SELECT id, task_id, posyandu_id, reported_by, outcome_code, notes, client_mutation_id, reported_at, created_at FROM visit_outcomes;
    DROP TABLE visit_outcomes;
    ALTER TABLE visit_outcomes_v2 RENAME TO visit_outcomes;
    COMMIT;
  `);
  db.exec(`PRAGMA foreign_keys = ON`);
}

// Verdict DUPLICATE untuk baris impor yang sudah ada (impor ulang ramah):
// CHECK lama hanya ACCEPTED/REJECTED — bangun ulang tabel bila belum mengenalinya.
const importRowsDef = db
  .query(
    `SELECT sql FROM sqlite_master WHERE type='table' AND name='import_rows'`,
  )
  .get() as { sql?: string } | null;
if (importRowsDef?.sql && !importRowsDef.sql.includes("'DUPLICATE'")) {
  db.exec(`PRAGMA foreign_keys = OFF`);
  db.exec(`
    BEGIN;
    CREATE TABLE import_rows_v2 (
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
    INSERT INTO import_rows_v2 (id, import_run_id, source_file, row_number, payload, verdict, error_code, error_message, created_at)
      SELECT id, import_run_id, source_file, row_number, payload, verdict, error_code, error_message, created_at FROM import_rows;
    DROP TABLE import_rows;
    ALTER TABLE import_rows_v2 RENAME TO import_rows;
    CREATE INDEX IF NOT EXISTS idx_import_rows_run_file ON import_rows(import_run_id, source_file, row_number);
    COMMIT;
  `);
  db.exec(`PRAGMA foreign_keys = ON`);
}
const importRunCols = db.query(`PRAGMA table_info(import_runs)`).all() as {
  name: string;
}[];
if (
  importRunCols.length > 0 &&
  !importRunCols.some((c) => c.name === "inserted")
) {
  db.exec(
    `ALTER TABLE import_runs ADD COLUMN inserted INTEGER NOT NULL DEFAULT 0`,
  );
}

// Alasan absen terstruktur + tanggal janji pada outcome kader (aditif untuk DB lama).
const outcomeCols = db.query(`PRAGMA table_info(visit_outcomes)`).all() as {
  name: string;
}[];
if (!outcomeCols.some((c) => c.name === "absence_reason")) {
  db.exec(`ALTER TABLE visit_outcomes ADD COLUMN absence_reason TEXT`);
}
if (!outcomeCols.some((c) => c.name === "promised_date")) {
  db.exec(`ALTER TABLE visit_outcomes ADD COLUMN promised_date TEXT`);
}
// Berat terstruktur hasil kunjungan kader (UNIDA-518), kg.
if (!outcomeCols.some((c) => c.name === "weight_kg")) {
  db.exec(`ALTER TABLE visit_outcomes ADD COLUMN weight_kg REAL`);
}
// Draf pengingat kanonis per tugas kunjungan (UNIDA-530): satu draf per
// tugas disimpan langsung di visit_tasks, tidak perlu tabel atau join baru.
const taskCols = db.query(`PRAGMA table_info(visit_tasks)`).all() as {
  name: string;
}[];
for (const col of [
  "reminder_draft",
  "reminder_follow_up_reason",
  "reminder_draft_status",
  "reminder_draft_source",
  "reminder_draft_edited_by",
  "reminder_draft_edited_at",
  "reminder_rejected_reason",
]) {
  if (taskCols.length > 0 && !taskCols.some((c) => c.name === col)) {
    db.exec(`ALTER TABLE visit_tasks ADD COLUMN ${col} TEXT`);
  }
}

// Provenans edit manual (UJI-02): impor ulang tidak menimpa catatan bidan.
if (!childCols.some((c) => c.name === "profile_source")) {
  db.exec(
    `ALTER TABLE children ADD COLUMN profile_source TEXT NOT NULL DEFAULT 'IMPORT'`,
  );
}
const immCols = db.query(`PRAGMA table_info(immunizations)`).all() as {
  name: string;
}[];
if (!immCols.some((c) => c.name === "source")) {
  db.exec(
    `ALTER TABLE immunizations ADD COLUMN source TEXT NOT NULL DEFAULT 'IMPORT'`,
  );
}
if (!immCols.some((c) => c.name === "edited_by_user_id")) {
  db.exec(`ALTER TABLE immunizations ADD COLUMN edited_by_user_id TEXT`);
}
if (!immCols.some((c) => c.name === "edited_at")) {
  db.exec(`ALTER TABLE immunizations ADD COLUMN edited_at TEXT`);
}

export const uuid = () => crypto.randomUUID();
export const nowIso = () => new Date().toISOString();
export const json = (v: unknown) => JSON.stringify(v);
