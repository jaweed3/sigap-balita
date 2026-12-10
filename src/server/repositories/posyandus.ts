import { db } from "../infrastructure/db";

export interface PosyanduRow {
  id: string;
  name: string;
  village: string | null;
  puskesmas_name: string | null;
  scan_config: string;
  message_templates: string;
}

export function insertPosyandu(row: Omit<PosyanduRow, never> & { created_at: string; updated_at: string }): void {
  db.query(
    `INSERT INTO posyandus (id, name, village, puskesmas_name, scan_config, message_templates, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(row.id, row.name, row.village, row.puskesmas_name, row.scan_config, row.message_templates, row.created_at, row.updated_at);
}

export function findPosyandu(id: string): PosyanduRow | null {
  return (db.query(`SELECT * FROM posyandus WHERE id = ?`).get(id) as PosyanduRow | null) ?? null;
}

export function countPosyandus(): number {
  return (db.query(`SELECT COUNT(*) AS n FROM posyandus`).get() as { n: number }).n;
}
