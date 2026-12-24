import { db } from "@server/infrastructure/db";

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
  /** Provenans baris: 'MANUAL' bila ditandai bidan di aplikasi (UJI-02). */
  source?: string;
  edited_by_user_id?: string | null;
  edited_at?: string | null;
  created_at: string;
}

export function insertImmunization(r: ImmunizationRecord): void {
  db.query(
    `INSERT INTO immunizations (id, posyandu_id, child_id, import_run_id, antigen, dose_status, date_given, due_date, place, source, edited_by_user_id, edited_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
    r.source ?? "IMPORT",
    r.edited_by_user_id ?? null,
    r.edited_at ?? null,
    r.created_at,
  );
}

export function listImmunizations(posyanduId: string): ImmunizationRecord[] {
  return db
    .query(`SELECT * FROM immunizations WHERE posyandu_id = ?`)
    .all(posyanduId) as ImmunizationRecord[];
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
  editedByUserId?: string | null,
): void {
  if (editedByUserId) {
    // Edit manual bidan: tandai provenans supaya impor ulang tidak menimpa
    // senyap-senyap (UJI-02).
    db.query(
      `UPDATE immunizations SET dose_status = ?, date_given = COALESCE(?, date_given), place = COALESCE(?, place), due_date = COALESCE(?, due_date), source = 'MANUAL', edited_by_user_id = ?, edited_at = ? WHERE id = ?`,
    ).run(
      doseStatus,
      dateGiven,
      place ?? null,
      dueDate ?? null,
      editedByUserId,
      new Date().toISOString(),
      id,
    );
    return;
  }
  db.query(
    `UPDATE immunizations SET dose_status = ?, date_given = COALESCE(?, date_given), place = COALESCE(?, place), due_date = COALESCE(?, due_date) WHERE id = ?`,
  ).run(doseStatus, dateGiven, place ?? null, dueDate ?? null, id);
}

/** Terapkan perubahan status imunisasi dari impor ulang (mis. DUE → GIVEN). */
export function updateImmunizationImportFields(
  id: string,
  fields: {
    dose_status: string;
    date_given: string | null;
    place: string | null;
  },
): void {
  db.query(
    `UPDATE immunizations SET dose_status = ?, date_given = COALESCE(?, date_given), place = COALESCE(?, place) WHERE id = ?`,
  ).run(fields.dose_status, fields.date_given, fields.place, id);
}

export interface ImmunizationCounts {
  given: number;
  missed: number;
  due: number;
  total: number;
}

/** Hitungan imunisasi per balita via agregat SQL (UNIDA-521). */
export function immunizationCountsByChild(
  posyanduId: string,
  childIds?: string[],
): Map<string, ImmunizationCounts> {
  const out = new Map<string, ImmunizationCounts>();
  if (childIds && childIds.length === 0) return out;
  const scope = childIds
    ? `AND child_id IN (${childIds.map(() => "?").join(", ")})`
    : "";
  const rows = db
    .query(
      `SELECT child_id,
              SUM(dose_status = 'GIVEN') AS given,
              SUM(dose_status = 'MISSED') AS missed,
              SUM(dose_status = 'DUE') AS due,
              COUNT(*) AS total
       FROM immunizations WHERE posyandu_id = ? ${scope}
       GROUP BY child_id`,
    )
    .all(posyanduId, ...((childIds ?? []) as never[])) as ({
    child_id: string;
  } & ImmunizationCounts)[];
  for (const r of rows) {
    out.set(r.child_id, {
      given: r.given ?? 0,
      missed: r.missed ?? 0,
      due: r.due ?? 0,
      total: r.total ?? 0,
    });
  }
  return out;
}
