import { db } from "../infrastructure/db";
import type { PublicUser } from "../../shared/types";

export interface UserRow extends PublicUser {
  password_hash: string;
  phone_pseudonym: string | null;
  is_active: number;
}

export function findUserByUsername(username: string): UserRow | null {
  return (
    (db
      .query(`SELECT * FROM users WHERE username = ? AND is_active = 1`)
      .get(username) as UserRow | null) ?? null
  );
}

export function findUserById(id: string): UserRow | null {
  return (
    (db
      .query(`SELECT * FROM users WHERE id = ? AND is_active = 1`)
      .get(id) as UserRow | null) ?? null
  );
}

/** Pengguna pertama dengan peran tertentu dalam satu posyandu (mis. bidan untuk sapaan bot WA). */
export function findUserByRole(
  posyanduId: string,
  role: string,
): UserRow | null {
  return (
    (db
      .query(
        `SELECT * FROM users WHERE posyandu_id = ? AND role = ? AND is_active = 1 ORDER BY created_at LIMIT 1`,
      )
      .get(posyanduId, role) as UserRow | null) ?? null
  );
}

export function toPublicUser(u: UserRow): PublicUser {
  return {
    id: u.id,
    posyandu_id: u.posyandu_id,
    role: u.role,
    display_name: u.display_name,
    username: u.username,
  };
}

export function insertUser(u: {
  id: string;
  posyandu_id: string;
  role: string;
  display_name: string;
  username: string;
  password_hash: string;
  phone_pseudonym: string | null;
  created_at: string;
  updated_at: string;
}): void {
  db.query(
    `INSERT INTO users (id, posyandu_id, role, display_name, username, password_hash, phone_pseudonym, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    u.id,
    u.posyandu_id,
    u.role,
    u.display_name,
    u.username,
    u.password_hash,
    u.phone_pseudonym,
    u.created_at,
    u.updated_at,
  );
}

export function insertKaderAssignment(a: {
  id: string;
  posyandu_id: string;
  kader_user_id: string;
  rt_rw: string;
  dasawisma: string | null;
  created_at: string;
}): void {
  db.query(
    `INSERT INTO kader_assignments (id, posyandu_id, kader_user_id, rt_rw, dasawisma, is_primary, created_at)
     VALUES (?, ?, ?, ?, ?, 1, ?)`,
  ).run(
    a.id,
    a.posyandu_id,
    a.kader_user_id,
    a.rt_rw,
    a.dasawisma,
    a.created_at,
  );
}

/** Ganti hash kata sandi pengguna (alur ganti kata sandi terautentikasi). */
export function updateUserPassword(
  userId: string,
  passwordHash: string,
  updatedAt: string,
): void {
  db.query(
    `UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ? AND is_active = 1`,
  ).run(passwordHash, updatedAt, userId);
}

/** Wilayah (RT/RW) yang ditugaskan ke satu kader — untuk membatasi tampilan Wilayah Saya. */
export function listKaderAssignmentsByKader(
  kaderId: string,
  posyanduId: string,
): any[] {
  return db
    .query(
      `SELECT * FROM kader_assignments WHERE posyandu_id = ? AND kader_user_id = ? ORDER BY rt_rw`,
    )
    .all(posyanduId, kaderId) as any[];
}

export interface KaderAssignmentRow {
  id: string;
  posyandu_id: string;
  kader_user_id: string;
  kader_label: string | null;
  rt_rw: string;
  dasawisma: string | null;
}

/** Penugasan kader ↔ RT untuk Pengaturan bidan, dengan label nama kader. */
export function listKaderAssignmentsWithLabel(
  posyanduId: string,
): KaderAssignmentRow[] {
  return db
    .query(
      `SELECT a.id, a.posyandu_id, a.kader_user_id, u.display_name AS kader_label, a.rt_rw, a.dasawisma
       FROM kader_assignments a JOIN users u ON u.id = a.kader_user_id
       WHERE a.posyandu_id = ? ORDER BY a.rt_rw, u.display_name`,
    )
    .all(posyanduId) as KaderAssignmentRow[];
}

export function getKaderAssignment(
  id: string,
  posyanduId: string,
): KaderAssignmentRow | null {
  return (
    listKaderAssignmentsWithLabel(posyanduId).find((a) => a.id === id) ?? null
  );
}

/** Ubah wilayah satu penugasan kader (pengaturan bidan). */
export function updateKaderAssignment(
  id: string,
  posyanduId: string,
  fields: { rt_rw: string; dasawisma: string | null },
): void {
  db.query(
    `UPDATE kader_assignments SET rt_rw = ?, dasawisma = ? WHERE id = ? AND posyandu_id = ?`,
  ).run(fields.rt_rw, fields.dasawisma, id, posyanduId);
}

export function listKaderAssignments(posyanduId: string): any[] {
  return db
    .query(
      `SELECT * FROM kader_assignments WHERE posyandu_id = ? ORDER BY rt_rw`,
    )
    .all(posyanduId) as any[];
}
