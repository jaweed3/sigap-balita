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
const childCols = db.query(`PRAGMA table_info(children)`).all() as { name: string }[];
if (!childCols.some((c) => c.name === "mother_phone")) {
  db.exec(`ALTER TABLE children ADD COLUMN mother_phone TEXT`);
}
if (!childCols.some((c) => c.name === "pending_register_json")) {
  db.exec(`ALTER TABLE children ADD COLUMN pending_register_json TEXT`);
  db.exec(`ALTER TABLE children ADD COLUMN pending_register_at TEXT`);
}
const convCols = db.query(`PRAGMA table_info(wa_conversations)`).all() as { name: string }[];
if (convCols.length > 0 && !convCols.some((c) => c.name === "draft_json")) {
  db.exec(`ALTER TABLE wa_conversations ADD COLUMN draft_json TEXT`);
}
if (convCols.length > 0 && !convCols.some((c) => c.name === "forward_greeted_at")) {
  db.exec(`ALTER TABLE wa_conversations ADD COLUMN forward_greeted_at TEXT`);
}

export const uuid = () => crypto.randomUUID();
export const nowIso = () => new Date().toISOString();
export const json = (v: unknown) => JSON.stringify(v);
