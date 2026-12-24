import { db } from "@server/infrastructure/db";
import type { ChildRecord } from "@server/modules/children/repository/children/children";

/** Terapkan koreksi profil dari impor ulang (upsert-with-diff): field yang diberikan pemanggil saja yang ditulis. */
export function updateChildImportFields(
  childId: string,
  fields: Partial<
    Pick<
      ChildRecord,
      | "child_name"
      | "date_of_birth"
      | "sex"
      | "mother_name"
      | "mother_phone"
      | "rt_rw"
      | "dasawisma"
      | "has_kia_book"
      | "birth_weight_kg"
      | "status"
    >
  >,
): void {
  const sets: string[] = [];
  const values: unknown[] = [];
  for (const col of [
    "child_name",
    "date_of_birth",
    "sex",
    "mother_name",
    "mother_phone",
    "rt_rw",
    "dasawisma",
    "has_kia_book",
    "birth_weight_kg",
    "status",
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

/** Catat/perbarui nomor WA ibu oleh bidan/kader (format kanonik 62…, sudah dinormalisasi pemanggil). */
export function updateChildMotherPhone(childId: string, phone: string): void {
  db.query(
    `UPDATE children SET mother_phone = ?, profile_source = 'MANUAL', updated_at = ? WHERE id = ?`,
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
  // Edit profil manual bidan menandai provenans (UJI-02).
  sets.push("profile_source = 'MANUAL'");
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
