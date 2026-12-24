import { db } from "@server/infrastructure/db";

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

/** Penimbangan satu balita, terbaru dulu (jawaban bot "tanya berat"). */
export function listMeasurementsByChild(childId: string): MeasurementRecord[] {
  return db
    .query(
      `SELECT * FROM measurements WHERE child_id = ? ORDER BY measured_date DESC`,
    )
    .all(childId) as MeasurementRecord[];
}

/** Terapkan koreksi satu baris pengukuran dari impor ulang. */
export function updateMeasurementImportFields(
  id: string,
  fields: {
    weight_kg: number;
    height_cm: number | null;
    period_label: string;
    status_marker_from_source: string | null;
  },
): void {
  db.query(
    `UPDATE measurements SET weight_kg = ?, height_cm = ?, period_label = ?, status_marker_from_source = ? WHERE id = ?`,
  ).run(
    fields.weight_kg,
    fields.height_cm,
    fields.period_label,
    fields.status_marker_from_source,
    id,
  );
}

/**
 * Dua penimbangan terakhir per balita (UNIDA-521): cukup untuk DTO
 * daftar (terakhir + tren) tanpa memuat seluruh riwayat posyandu.
 * Hasil per anak urut naik tanggal.
 */
export function listLatestMeasurementsPerChild(
  posyanduId: string,
  childIds?: string[],
): MeasurementRecord[] {
  if (childIds && childIds.length === 0) return [];
  const scope = childIds
    ? `AND child_id IN (${childIds.map(() => "?").join(", ")})`
    : "";
  return db
    .query(
      `SELECT * FROM (
         SELECT *, ROW_NUMBER() OVER (
           PARTITION BY child_id ORDER BY measured_date DESC, created_at DESC
         ) AS rn
         FROM measurements WHERE posyandu_id = ? ${scope}
       ) WHERE rn <= 2 ORDER BY child_id, measured_date`,
    )
    .all(posyanduId, ...((childIds ?? []) as never[])) as MeasurementRecord[];
}
