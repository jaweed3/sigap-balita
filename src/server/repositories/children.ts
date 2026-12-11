import { db } from "../infrastructure/db";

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
  created_at: string;
  updated_at: string;
}

export function insertChild(c: ChildRecord): void {
  db.query(
    `INSERT INTO children (id, posyandu_id, child_alias, child_name, date_of_birth, sex, mother_name, mother_phone, health_history, allergies, blood_type, rt_rw, dasawisma, has_kia_book, birth_weight_kg, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
    c.created_at,
    c.updated_at,
  );
}

export function listChildren(posyanduId: string): ChildRecord[] {
  return db
    .query(`SELECT * FROM children WHERE posyandu_id = ? ORDER BY child_alias`)
    .all(posyanduId) as ChildRecord[];
}

export interface MeasurementRecord {
  id: string;
  posyandu_id: string;
  child_id: string;
  import_run_id: string | null;
  measured_date: string;
  period_label: string;
  weight_kg: number;
  height_cm: number | null;
  source: string;
  status_marker_from_source: string | null;
  created_at: string;
}

export function insertMeasurement(m: MeasurementRecord): void {
  db.query(
    `INSERT INTO measurements (id, posyandu_id, child_id, import_run_id, measured_date, period_label, weight_kg, height_cm, source, status_marker_from_source, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    m.id,
    m.posyandu_id,
    m.child_id,
    m.import_run_id,
    m.measured_date,
    m.period_label,
    m.weight_kg,
    m.height_cm,
    m.source,
    m.status_marker_from_source,
    m.created_at,
  );
}

export function listMeasurements(posyanduId: string): MeasurementRecord[] {
  return db
    .query(
      `SELECT * FROM measurements WHERE posyandu_id = ? ORDER BY measured_date`,
    )
    .all(posyanduId) as MeasurementRecord[];
}

export interface ImmunizationRecord {
  id: string;
  posyandu_id: string;
  child_id: string;
  import_run_id: string | null;
  antigen: string;
  dose_status: string;
  date_given: string | null;
  due_date: string | null;
  place: string | null;
  created_at: string;
}

export function insertImmunization(r: ImmunizationRecord): void {
  db.query(
    `INSERT INTO immunizations (id, posyandu_id, child_id, import_run_id, antigen, dose_status, date_given, due_date, place, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    r.id,
    r.posyandu_id,
    r.child_id,
    r.import_run_id,
    r.antigen,
    r.dose_status,
    r.date_given,
    r.due_date,
    r.place,
    r.created_at,
  );
}

export function listImmunizations(posyanduId: string): ImmunizationRecord[] {
  return db
    .query(`SELECT * FROM immunizations WHERE posyandu_id = ?`)
    .all(posyanduId) as ImmunizationRecord[];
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

export function listImmunizationsByChild(
  childId: string,
): ImmunizationRecord[] {
  return db
    .query(
      `SELECT * FROM immunizations WHERE child_id = ? ORDER BY due_date, antigen`,
    )
    .all(childId) as ImmunizationRecord[];
}

/** Penimbangan satu balita, terbaru dulu (jawaban bot "tanya berat"). */
export function listMeasurementsByChild(childId: string): MeasurementRecord[] {
  return db
    .query(
      `SELECT * FROM measurements WHERE child_id = ? ORDER BY measured_date DESC`,
    )
    .all(childId) as MeasurementRecord[];
}

export function getChild(id: string, posyanduId: string): ChildRecord | null {
  return (
    (db
      .query(`SELECT * FROM children WHERE id = ? AND posyandu_id = ?`)
      .get(id, posyanduId) as ChildRecord | null) ?? null
  );
}

export function getImmunization(
  id: string,
  posyanduId: string,
): ImmunizationRecord | null {
  return (
    (db
      .query(`SELECT * FROM immunizations WHERE id = ? AND posyandu_id = ?`)
      .get(id, posyanduId) as ImmunizationRecord | null) ?? null
  );
}

/**
 * Ubah status imunisasi oleh bidan (custom: sudah vaksin / belum / terlewat).
 * `date_given` diisi saat GIVEN bila belum ada tanggal (verifikasi bidan di posyandu/pustu).
 */
export function updateImmunizationStatus(
  id: string,
  doseStatus: string,
  dateGiven: string | null,
  place?: string | null,
  dueDate?: string | null,
): void {
  db.query(
    `UPDATE immunizations SET dose_status = ?, date_given = COALESCE(?, date_given), place = COALESCE(?, place), due_date = COALESCE(?, due_date) WHERE id = ?`,
  ).run(doseStatus, dateGiven, place ?? null, dueDate ?? null, id);
}

/** Catat/perbarui nomor WA ibu oleh bidan/kader (format kanonik 62…, sudah dinormalisasi pemanggil). */
export function updateChildMotherPhone(childId: string, phone: string): void {
  db.query(
    `UPDATE children SET mother_phone = ?, updated_at = ? WHERE id = ?`,
  ).run(phone, new Date().toISOString(), childId);
}

/** Terapkan field register yang dikonfirmasi ibu via WA (hanya field yang diberikan). */
export function updateChildRegisterFields(
  childId: string,
  fields: {
    mother_name?: string;
    child_name?: string;
    date_of_birth?: string;
    sex?: string;
    rt_rw?: string;
  },
): void {
  const sets: string[] = [];
  const values: unknown[] = [];
  if (fields.mother_name) {
    sets.push("mother_name = ?");
    values.push(fields.mother_name);
  }
  if (fields.child_name) {
    sets.push("child_name = ?");
    values.push(fields.child_name);
  }
  if (fields.date_of_birth) {
    sets.push("date_of_birth = ?");
    values.push(fields.date_of_birth);
  }
  if (fields.sex === "L" || fields.sex === "P") {
    sets.push("sex = ?");
    values.push(fields.sex);
  }
  if (fields.rt_rw) {
    sets.push("rt_rw = ?");
    values.push(fields.rt_rw);
  }
  if (sets.length === 0) return;
  sets.push("updated_at = ?");
  values.push(new Date().toISOString(), childId);
  db.query(`UPDATE children SET ${sets.join(", ")} WHERE id = ?`).run(
    ...(values as any[]),
  );
}

/**
 * Edit profil penuh oleh bidan (issue #1/#4): hanya key yang ada di `fields`
 * yang ditulis — nilai null/explisit mengosongkan field opsional (kesehatan,
 * dasawisma). Validasi nilai adalah urusan service pemanggil.
 */
export function updateChildProfileFields(
  childId: string,
  fields: {
    mother_name?: string;
    mother_phone?: string;
    child_name?: string;
    date_of_birth?: string;
    sex?: string;
    rt_rw?: string;
    dasawisma?: string | null;
    health_history?: string | null;
    allergies?: string | null;
    blood_type?: string | null;
  },
): void {
  const sets: string[] = [];
  const values: unknown[] = [];
  for (const col of [
    "mother_name",
    "mother_phone",
    "child_name",
    "date_of_birth",
    "sex",
    "rt_rw",
    "dasawisma",
    "health_history",
    "allergies",
    "blood_type",
  ] as const) {
    if (col in fields) {
      sets.push(`${col} = ?`);
      values.push(fields[col] ?? null);
    }
  }
  if (sets.length === 0) return;
  sets.push("updated_at = ?");
  values.push(new Date().toISOString(), childId);
  db.query(`UPDATE children SET ${sets.join(", ")} WHERE id = ?`).run(
    ...(values as any[]),
  );
}

/**
 * Perubahan register dari WA menunggu keputusan bidan (pending approval).
 * json=null membersihkan antrean (setelah diputuskan bidan). Data lama
 * di kolom register TIDAK berubah selama pending belum disetujui.
 */
export function setChildPendingRegister(
  childId: string,
  json: string | null,
  at: string | null,
): void {
  db.query(
    `UPDATE children SET pending_register_json = ?, pending_register_at = ? WHERE id = ?`,
  ).run(json, at, childId);
}
