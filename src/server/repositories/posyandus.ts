import { db } from "../infrastructure/db";

export interface PosyanduRow {
  id: string;
  name: string;
  village: string | null;
  puskesmas_name: string | null;
  scan_config: string;
  message_templates: string;
}

export function insertPosyandu(
  row: Omit<PosyanduRow, never> & { created_at: string; updated_at: string },
): void {
  db.query(
    `INSERT INTO posyandus (id, name, village, puskesmas_name, scan_config, message_templates, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    row.id,
    row.name,
    row.village,
    row.puskesmas_name,
    row.scan_config,
    row.message_templates,
    row.created_at,
    row.updated_at,
  );
}

export function findPosyandu(id: string): PosyanduRow | null {
  return (
    (db
      .query(`SELECT * FROM posyandus WHERE id = ?`)
      .get(id) as PosyanduRow | null) ?? null
  );
}

/** Gabungkan (merge) key baru ke scan_config JSON posyandu — key lain tidak disentuh. */
export function mergePosyanduScanConfig(
  posyanduId: string,
  patch: Record<string, unknown>,
): void {
  const row = findPosyandu(posyanduId);
  let cfg: Record<string, unknown> = {};
  try {
    cfg = JSON.parse(row?.scan_config ?? "{}") as Record<string, unknown>;
  } catch {
    cfg = {};
  }
  db.query(
    `UPDATE posyandus SET scan_config = ?, updated_at = ? WHERE id = ?`,
  ).run(
    JSON.stringify({ ...cfg, ...patch }),
    new Date().toISOString(),
    posyanduId,
  );
}

/** Gabungkan (merge) satu template teretujui ke message_templates JSON posyandu. */
export function mergePosyanduMessageTemplate(
  posyanduId: string,
  code: string,
  text: string,
): void {
  const row = findPosyandu(posyanduId);
  let templates: Record<string, unknown> = {};
  try {
    templates = JSON.parse(row?.message_templates ?? "{}") as Record<
      string,
      unknown
    >;
  } catch {
    templates = {};
  }
  db.query(
    `UPDATE posyandus SET message_templates = ?, updated_at = ? WHERE id = ?`,
  ).run(
    JSON.stringify({ ...templates, [code]: text }),
    new Date().toISOString(),
    posyanduId,
  );
}

/** Semua posyandu — untuk scheduler pengingat harian. */
export function listAllPosyandus(): PosyanduRow[] {
  return db.query(`SELECT * FROM posyandus`).all() as PosyanduRow[];
}

export function countPosyandus(): number {
  return (
    db.query(`SELECT COUNT(*) AS n FROM posyandus`).get() as { n: number }
  ).n;
}
