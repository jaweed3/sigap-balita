import { db } from "@server/infrastructure/db";

export type PosyanduKind = "real" | "demo";

export interface PosyanduRow {
  id: string;
  kind: PosyanduKind;
  name: string;
  village: string | null;
  puskesmas_name: string | null;
  scan_config: string;
  message_templates: string;
}

export function insertPosyandu(
  row: Omit<PosyanduRow, "kind"> & {
    kind?: PosyanduKind;
    created_at: string;
    updated_at: string;
  },
): void {
  db.query(
    `INSERT INTO posyandus (id, kind, name, village, puskesmas_name, scan_config, message_templates, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    row.id,
    row.kind ?? "real",
    row.name,
    row.village,
    row.puskesmas_name,
    row.scan_config,
    row.message_templates,
    row.created_at,
    row.updated_at,
  );
}

/** Posyandu pertama dengan jenis tertentu (install tunggal: 1 real + 1 demo). */
export function findPosyanduByKind(kind: PosyanduKind): PosyanduRow | null {
  return (
    (db
      .query(
        `SELECT * FROM posyandus WHERE kind = ? ORDER BY created_at LIMIT 1`,
      )
      .get(kind) as PosyanduRow | null) ?? null
  );
}

export function countPosyandusByKind(kind: PosyanduKind): number {
  return (
    db
      .query(`SELECT COUNT(*) AS n FROM posyandus WHERE kind = ?`)
      .get(kind) as { n: number }
  ).n;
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
