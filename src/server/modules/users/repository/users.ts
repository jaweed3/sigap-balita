import { db } from "@server/infrastructure/db";
import { findPosyandu } from "@server/modules/shared/repository/posyandus";
import type { PublicUser } from "@shared/types";

export interface UserRow extends Omit<
  PublicUser,
  "must_change_password" | "is_demo"
> {
  password_hash: string;
  must_change_password: number;
  is_demo: number;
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

/**
 * Login production: identifier boleh email ATAU username (keduanya
 * case-insensitive). Hanya akun asli (is_demo=0) — username yang sama
 * di workspace demo (mis. "bidan") tidak boleh menghalangi akun asli.
 * Bila username & email cocok ke orang berbeda, username didahulukan.
 */
export function findUserByUsernameOrEmail(identifier: string): UserRow | null {
  const idf = identifier.trim();
  return (
    (db
      .query(
        `SELECT * FROM users
         WHERE is_active = 1 AND is_demo = 0 AND (lower(username) = lower(?) OR lower(email) = lower(?))
         ORDER BY CASE WHEN lower(username) = lower(?) THEN 0 ELSE 1 END
         LIMIT 1`,
      )
      .get(idf, idf, idf) as UserRow | null) ?? null
  );
}

/** Akun demo berdasarkan username — khusus workspace demo (untuk demo-login). */
export function findDemoUserByUsername(username: string): UserRow | null {
  return (
    (db
      .query(
        `SELECT u.* FROM users u
         JOIN posyandus p ON p.id = u.posyandu_id
         WHERE u.is_active = 1 AND u.is_demo = 1 AND p.kind = 'demo'
           AND lower(u.username) = lower(?)`,
      )
      .get(username.trim()) as UserRow | null) ?? null
  );
}

export function findUserByPosyanduUsername(
  posyanduId: string,
  username: string,
): UserRow | null {
  return (
    (db
      .query(
        `SELECT * FROM users WHERE posyandu_id = ? AND lower(username) = lower(?)`,
      )
      .get(posyanduId, username.trim()) as UserRow | null) ?? null
  );
}

export function findUserByPosyanduEmail(
  posyanduId: string,
  email: string,
): UserRow | null {
  return (
    (db
      .query(
        `SELECT * FROM users WHERE posyandu_id = ? AND lower(email) = lower(?)`,
      )
      .get(posyanduId, email.trim()) as UserRow | null) ?? null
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
    email: u.email ?? null,
    is_demo: (u.is_demo ?? 0) === 1,
    must_change_password: u.must_change_password === 1,
    posyandu_name: findPosyandu(u.posyandu_id)?.name ?? "",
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
  email?: string | null;
  isDemo?: boolean;
  mustChangePassword?: boolean;
}): void {
  db.query(
    `INSERT INTO users (id, posyandu_id, role, display_name, username, email, is_demo, password_hash, must_change_password, phone_pseudonym, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    u.id,
    u.posyandu_id,
    u.role,
    u.display_name,
    u.username,
    u.email ?? null,
    u.isDemo ? 1 : 0,
    u.password_hash,
    u.mustChangePassword ? 1 : 0,
    u.phone_pseudonym,
    u.created_at,
    u.updated_at,
  );
}

/** Seluruh pengguna satu posyandu (bidan dulu) untuk kelola pengguna. */
export function listUsersByPosyandu(posyanduId: string): UserRow[] {
  return db
    .query(
      `SELECT * FROM users WHERE posyandu_id = ?
       ORDER BY CASE role WHEN 'BIDAN' THEN 0 ELSE 1 END, display_name`,
    )
    .all(posyanduId) as UserRow[];
}

export function updateUserActive(
  userId: string,
  posyanduId: string,
  active: boolean,
): void {
  db.query(
    `UPDATE users SET is_active = ?, updated_at = datetime('now')
     WHERE id = ? AND posyandu_id = ?`,
  ).run(active ? 1 : 0, userId, posyanduId);
}

export interface DemoAccount {
  username: string;
  display_name: string;
  role: "BIDAN" | "KADER";
  rt_rw: string | null;
}

/** Akun workspace demo untuk pemilih peran di Login Demo (publik, tanpa rahasia). */
export function listDemoAccounts(): DemoAccount[] {
  const rows = db
    .query(
      `SELECT u.username, u.display_name, u.role, a.rt_rw
       FROM users u
       JOIN posyandus p ON p.id = u.posyandu_id
       LEFT JOIN kader_assignments a
         ON a.kader_user_id = u.id AND a.is_primary = 1
       WHERE p.kind = 'demo' AND u.is_demo = 1 AND u.is_active = 1
       ORDER BY CASE u.role WHEN 'BIDAN' THEN 0 ELSE 1 END, u.username`,
    )
    .all() as Array<DemoAccount>;
  return rows.map((r) => ({
    ...r,
    display_name: r.display_name.replace(/\s*\(sintetis\)\s*$/i, ""),
  }));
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

/**
 * Ganti hash kata sandi. Default melepas flag paksa-ganti (alur ganti
 * sandi terautentikasi); reset oleh bidan menyetelnya lagi agar kader
 * wajib mengganti sandi sementara saat login pertama.
 */
export function updateUserPassword(
  userId: string,
  passwordHash: string,
  updatedAt: string,
  mustChangePassword = false,
): void {
  db.query(
    `UPDATE users SET password_hash = ?, must_change_password = ?, updated_at = ? WHERE id = ? AND is_active = 1`,
  ).run(passwordHash, mustChangePassword ? 1 : 0, updatedAt, userId);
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
