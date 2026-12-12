import { Database } from "bun:sqlite";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";

const dbPath = process.env.DATABASE_PATH ?? "data/app.db";
mkdirSync(dirname(dbPath), { recursive: true });

export const db = new Database(dbPath, { create: true });
db.exec("PRAGMA foreign_keys = ON;");
db.exec(readFileSync(join(import.meta.dir, "schema.sqlite.sql"), "utf8"));

// Migrasi aditif untuk DB yang sudah terisi sebelum kolom ini ada:
// CREATE TABLE IF NOT EXISTS tidak menambah kolom ke tabel existing.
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

export const uuid = () => crypto.randomUUID();
export const nowIso = () => new Date().toISOString();
export const json = (v: unknown) => JSON.stringify(v);
