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
    `INSERT INTO children (id, posyandu_id, child_alias, child_name, date_of_birth, sex, mother_name, mother_phone, rt_rw, dasawisma, has_kia_book, birth_weight_kg, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(c.id, c.posyandu_id, c.child_alias, c.child_name, c.date_of_birth, c.sex, c.mother_name, c.mother_phone ?? null, c.rt_rw, c.dasawisma, c.has_kia_book, c.birth_weight_kg, c.status, c.created_at, c.updated_at);
}

export function listChildren(posyanduId: string): ChildRecord[] {
  return db.query(`SELECT * FROM children WHERE posyandu_id = ? ORDER BY child_alias`).all(posyanduId) as ChildRecord[];
}

export interface MeasurementRecord {
  id: string; posyandu_id: string; child_id: string; import_run_id: string | null;
  measured_date: string; period_label: string; weight_kg: number; height_cm: number | null;
  source: string; status_marker_from_source: string | null; created_at: string;
}

export function insertMeasurement(m: MeasurementRecord): void {
  db.query(
    `INSERT INTO measurements (id, posyandu_id, child_id, import_run_id, measured_date, period_label, weight_kg, height_cm, source, status_marker_from_source, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(m.id, m.posyandu_id, m.child_id, m.import_run_id, m.measured_date, m.period_label, m.weight_kg, m.height_cm, m.source, m.status_marker_from_source, m.created_at);
}

export function listMeasurements(posyanduId: string): MeasurementRecord[] {
  return db.query(`SELECT * FROM measurements WHERE posyandu_id = ? ORDER BY measured_date`).all(posyanduId) as MeasurementRecord[];
}

export interface ImmunizationRecord {
  id: string; posyandu_id: string; child_id: string; import_run_id: string | null;
  antigen: string; dose_status: string; date_given: string | null; due_date: string | null; place: string | null; created_at: string;
}

export function insertImmunization(r: ImmunizationRecord): void {
  db.query(
    `INSERT INTO immunizations (id, posyandu_id, child_id, import_run_id, antigen, dose_status, date_given, due_date, place, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(r.id, r.posyandu_id, r.child_id, r.import_run_id, r.antigen, r.dose_status, r.date_given, r.due_date, r.place, r.created_at);
}

export function listImmunizations(posyanduId: string): ImmunizationRecord[] {
  return db.query(`SELECT * FROM immunizations WHERE posyandu_id = ?`).all(posyanduId) as ImmunizationRecord[];
}

/** Cari balita dari nomor WA ibu pengirim (jalur masuk Baileys; demo satu workspace aktif). */
export function findChildByMotherPhone(phone: string): ChildRecord | null {
  return (db.query(`SELECT * FROM children WHERE mother_phone = ? ORDER BY created_at DESC LIMIT 1`).get(phone) as ChildRecord | null) ?? null;
}

export function getChild(id: string, posyanduId: string): ChildRecord | null {
  return (db.query(`SELECT * FROM children WHERE id = ? AND posyandu_id = ?`).get(id, posyanduId) as ChildRecord | null) ?? null;
}

export function getImmunization(id: string, posyanduId: string): ImmunizationRecord | null {
  return (db.query(`SELECT * FROM immunizations WHERE id = ? AND posyandu_id = ?`).get(id, posyanduId) as ImmunizationRecord | null) ?? null;
}

/**
 * Ubah status imunisasi oleh bidan (custom: sudah vaksin / belum / terlewat).
 * `date_given` diisi saat GIVEN bila belum ada tanggal (verifikasi bidan di posyandu/pustu).
 */
export function updateImmunizationStatus(id: string, doseStatus: string, dateGiven: string | null): void {
  db.query(`UPDATE immunizations SET dose_status = ?, date_given = COALESCE(?, date_given) WHERE id = ?`)
    .run(doseStatus, dateGiven, id);
}
