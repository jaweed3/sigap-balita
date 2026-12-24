import { db } from "@server/infrastructure/db";

export interface ChildRecord {
  id: string;
  posyandu_id: string;
  child_alias: string;
  child_name: string;
  date_of_birth: string;
  sex: string;
  mother_name: string | null;
  mother_phone: string | null;
  health_history?: string | null;
  allergies?: string | null;
  blood_type?: string | null;
  pending_register_json: string | null;
  pending_register_at: string | null;
  rt_rw: string;
  dasawisma: string | null;
  has_kia_book: number;
  birth_weight_kg: number | null;
  status: string;
  /** Provenans profil: 'MANUAL' bila diubah bidan/kader di aplikasi (UJI-02). */
  profile_source?: string | null;
  created_at: string;
  updated_at: string;
}

export function insertChild(c: ChildRecord): void {
  db.query(
    `INSERT INTO children (id, posyandu_id, child_alias, child_name, date_of_birth, sex, mother_name, mother_phone, health_history, allergies, blood_type, rt_rw, dasawisma, has_kia_book, birth_weight_kg, status, profile_source, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    c.id,
    c.posyandu_id,
    c.child_alias,
    c.child_name,
    c.date_of_birth,
    c.sex,
    c.mother_name,
    c.mother_phone ?? null,
    c.health_history ?? null,
    c.allergies ?? null,
    c.blood_type ?? null,
    c.rt_rw,
    c.dasawisma,
    c.has_kia_book,
    c.birth_weight_kg,
    c.status,
    c.profile_source ?? "IMPORT",
    c.created_at,
    c.updated_at,
  );
}

/**
 * Pemuatan daftar penuh satu posyandu — dipakai agen (scan), impor, dan
 * service ringkasan. Catatan Fase 2C (benchmark dulu, lihat
 * scripts/bench-api.ts): pada skala seed semua read terlayani <10ms;
 * bila posyandu membesar ke ratusan/ribuan balita, service ringkasan
 * akan beralih ke agregat SQL (latest-2 penimbangan + hitungan per
 * status) dan hanya mengambil baris halaman aktif — pemakai agen/impor
 * fungsi ini tidak disentuh rencana itu.
 */
export function listChildren(posyanduId: string): ChildRecord[] {
  return db
    .query(`SELECT * FROM children WHERE posyandu_id = ? ORDER BY child_alias`)
    .all(posyanduId) as ChildRecord[];
}

/** Total balita live satu workspace (badge menu — bukan snapshot SKDN siklus). */
export function countChildren(posyanduId: string): number {
  const row = db
    .query(`SELECT COUNT(*) AS n FROM children WHERE posyandu_id = ?`)
    .get(posyanduId) as { n: number } | null;
  return row?.n ?? 0;
}

/** Cari balita dari nomor WA ibu pengirim (jalur masuk Baileys; demo satu workspace aktif). */
export function findChildByMotherPhone(phone: string): ChildRecord | null {
  return (
    (db
      .query(
        `SELECT * FROM children WHERE mother_phone = ? ORDER BY created_at DESC LIMIT 1`,
      )
      .get(phone) as ChildRecord | null) ?? null
  );
}

/** Semua balita milik satu nomor WA ibu (ibu bisa punya >1 balita — bot meminta pilihan). */
export function listChildrenByMotherPhone(phone: string): ChildRecord[] {
  return db
    .query(`SELECT * FROM children WHERE mother_phone = ? ORDER BY child_alias`)
    .all(phone) as ChildRecord[];
}

export function getChild(id: string, posyanduId: string): ChildRecord | null {
  return (
    (db
      .query(`SELECT * FROM children WHERE id = ? AND posyandu_id = ?`)
      .get(id, posyanduId) as ChildRecord | null) ?? null
  );
}

/**
 * Daftar balita terfilter di SQL (UNIDA-521): pencarian/RT/wilayah
 * didorong ke query, bukan memuat seluruh posyandu lalu filter JS.
 */
export function listChildrenFiltered(
  posyanduId: string,
  filter: { q?: string; rt?: string; rts?: string[] } = {},
): ChildRecord[] {
  const where = ["posyandu_id = ?"];
  const params: unknown[] = [posyanduId];
  if (filter.rts) {
    if (filter.rts.length === 0) return [];
    where.push(`rt_rw IN (${filter.rts.map(() => "?").join(", ")})`);
    params.push(...filter.rts);
  }
  if (filter.rt && filter.rt !== "ALL") {
    where.push("rt_rw = ?");
    params.push(filter.rt);
  }
  const q = filter.q?.trim();
  if (q) {
    const like = `%${q.replace(/[%_\\]/g, "\\$&")}%`;
    where.push(
      "(child_name LIKE ? ESCAPE '\\' OR mother_name LIKE ? ESCAPE '\\' OR child_alias LIKE ? ESCAPE '\\' OR rt_rw LIKE ? ESCAPE '\\')",
    );
    params.push(like, like, like, like);
  }
  return db
    .query(
      `SELECT * FROM children WHERE ${where.join(" AND ")} ORDER BY child_alias`,
    )
    .all(...(params as never[])) as ChildRecord[];
}

/** Daftar RT satu posyandu (agregat SQL, tanpa memuat semua balita). */
export function listChildRtList(posyanduId: string): string[] {
  const rows = db
    .query(
      `SELECT DISTINCT rt_rw FROM children
       WHERE posyandu_id = ? AND rt_rw IS NOT NULL AND rt_rw <> ''
       ORDER BY rt_rw`,
    )
    .all(posyanduId) as { rt_rw: string }[];
  return rows.map((r) => r.rt_rw);
}

/** ID semua balita satu posyandu (untuk total agregat tanpa baris penuh). */
export function listChildIds(posyanduId: string): string[] {
  const rows = db
    .query(`SELECT id FROM children WHERE posyandu_id = ?`)
    .all(posyanduId) as { id: string }[];
  return rows.map((r) => r.id);
}
