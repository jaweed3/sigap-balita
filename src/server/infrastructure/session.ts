import { db, uuid } from "./db";
import { findUserById, type UserRow } from "../repositories/users";

/**
 * Sesi tersimpan di DB — bukan Map in-memory per proses. Dulu sesi hanya
 * hidup di memori proses yang membuat cookie; bila ada server lain yang
 * ikut listen di port yang sama (reusePort), request berikutnya mendarat
 * di proses lain dan ditolak "Belum login" padahal baru saja login.
 */
const TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 hari

interface SessionRow {
  token: string;
  user_id: string;
  expires_at: string;
}

export function createSession(userId: string): string {
  const token = uuid();
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  // Bersihkan sesi kedaluwarsa sekalian (format ISO dari JS selalu sama).
  db.query(`DELETE FROM sessions WHERE expires_at <= ?`).run(nowIso);
  db.query(
    `INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)`,
  ).run(token, userId, nowIso, new Date(now + TTL_MS).toISOString());
  return token;
}

/** Elysia memberikan headers sebagai record biasa; helper ini menerima keduanya. */
export type HeaderLike = Headers | Record<string, string | undefined>;

export function destroySession(headers: HeaderLike): void {
  const token = tokenFrom(headers);
  if (token) db.query(`DELETE FROM sessions WHERE token = ?`).run(token);
}

/**
 * Hapus semua sesi milik satu pengguna kecuali satu token (dipakai sesudah
 * ganti kata sandi: sesi aktif sekarang tetap hidup, sesi lain — termasuk
 * yang mungkin dicuri — diputus).
 */
export function destroyOtherSessions(
  userId: string,
  exceptToken?: string | null,
): void {
  if (exceptToken) {
    db.query(`DELETE FROM sessions WHERE user_id = ? AND token != ?`).run(
      userId,
      exceptToken,
    );
  } else {
    db.query(`DELETE FROM sessions WHERE user_id = ?`).run(userId);
  }
}

export function tokenFrom(headers: HeaderLike): string | null {
  const raw =
    typeof (headers as Headers).get === "function"
      ? ((headers as Headers).get("cookie") ?? "")
      : String(
          (headers as Record<string, string | undefined>)["cookie"] ??
            (headers as Record<string, string | undefined>)["Cookie"] ??
            "",
        );
  const m = raw.match(/(?:^|;\s*)sid=([^;]+)/);
  return m ? decodeURIComponent(m[1]) : null;
}

export function currentUser(headers: HeaderLike): UserRow | null {
  const token = tokenFrom(headers);
  if (!token) return null;
  const row = db
    .query(`SELECT token, user_id, expires_at FROM sessions WHERE token = ?`)
    .get(token) as SessionRow | null;
  if (!row) return null;
  if (Date.parse(row.expires_at) <= Date.now()) {
    db.query(`DELETE FROM sessions WHERE token = ?`).run(token);
    return null;
  }
  return findUserById(row.user_id);
}

export function sessionCookie(token: string): string {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `sid=${token}; HttpOnly; Path=/; SameSite=Lax${secure}`;
}
