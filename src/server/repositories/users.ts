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

export function listKaderAssignments(posyanduId: string): any[] {
  return db
    .query(
      `SELECT * FROM kader_assignments WHERE posyandu_id = ? ORDER BY rt_rw`,
    )
    .all(posyanduId) as any[];
}
