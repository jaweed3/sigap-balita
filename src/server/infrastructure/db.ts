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

export const uuid = () => crypto.randomUUID();
export const nowIso = () => new Date().toISOString();
export const json = (v: unknown) => JSON.stringify(v);
