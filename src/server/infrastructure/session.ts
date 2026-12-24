import { createHash, randomBytes } from "node:crypto";
import { db } from "@server/infrastructure/db";
import {
  findUserById,
  type UserRow,
} from "@server/modules/users/repository/users";
import { isProductionEnv } from "@server/infrastructure/env";

/**
 * Sesi tersimpan di DB — bukan Map in-memory per proses. Dulu sesi hanya
 * hidup di memori proses yang membuat cookie; bila ada server lain yang
 * ikut listen di port yang sama (reusePort), request berikutnya mendarat
 * di proses lain dan ditolak "Belum login" padahal baru saja login.
 *
 * Token di DB hanya disimpan sebagai hash SHA-256: bocornya file app.db
 * tidak memberi sesi yang bisa dipakai ulang. Cookie production memakai
 * prefix `__Host-` (wajib Secure + Path=/ + tanpa Domain) agar subdomain
 * lain di domain induk tidak bisa menanam cookie untuk origin ini.
 */
const TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 hari (absolute, tidak bergeser)
export const SESSION_TTL_SECONDS = TTL_MS / 1000;
/** Sesi demo berumur pendek — sandbox publik, bukan sesi akun asli. */
export const DEMO_SESSION_TTL_MS = 12 * 60 * 60 * 1000;
/** Umur sesi login production bila pengguna mencentang "Ingat saya". */
export const REMEMBER_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
/** Sesi mati bila tidak dipakai 48 jam (idle), walau umur absolutnya belum habis. */
const IDLE_MS = 48 * 60 * 60 * 1000;
/** last_seen_at ditulis ulang paling sering sekali per menit per sesi. */
const TOUCH_MIN_INTERVAL_MS = 60 * 1000;
/** Sesi aktif per pengguna; yang tertua digusur bila login baru melebihi ini. */
export const SESSION_MAX_PER_USER = 5;
/**
 * Akun demo dipakai bersama banyak juri (UNIDA-511): cap jauh lebih
 * longgar agar login demo ke-6 tidak menggusur juri lain. Sesi demo
 * tetap berumur pendek (12 jam) dan workspace-nya sandbox.
 */
export const DEMO_SESSION_MAX_PER_USER = 50;
const COOKIE_NAME = "sid";
const HOST_COOKIE_NAME = "__Host-sid";

interface SessionRow {
  token_hash: string;
  user_id: string;
  created_at: string;
  last_seen_at: string;
  expires_at: string;
}

function lastSeenOf(row: SessionRow): number {
  const seen = Date.parse(row.last_seen_at);
  return Number.isNaN(seen) ? Date.parse(row.created_at) : seen;
}

export function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function isProduction(): boolean {
  return isProductionEnv();
}

/** Hapus sesi absolut-kedaluwarsa dan sesi yang idle terlalu lama. */
export function purgeExpiredSessions(): void {
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const idleCutoffIso = new Date(now - IDLE_MS).toISOString();
  db.query(
    `DELETE FROM sessions
     WHERE expires_at <= ?
        OR COALESCE(NULLIF(last_seen_at, ''), created_at) < ?`,
  ).run(nowIso, idleCutoffIso);
}

export function createSession(
  userId: string,
  opts?: { ttlMs?: number },
): string {
  const token = randomBytes(32).toString("base64url");
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  // Bersihkan sesi kedaluwarsa sekalian (format ISO dari JS selalu sama).
  purgeExpiredSessions();
  db.query(
    `INSERT INTO sessions (token_hash, user_id, created_at, last_seen_at, expires_at) VALUES (?, ?, ?, ?, ?)`,
  ).run(
    hashSessionToken(token),
    userId,
    nowIso,
    nowIso,
    new Date(now + (opts?.ttlMs ?? TTL_MS)).toISOString(),
  );
  // Batasi sesi aktif per pengguna: sisakan yang terbaru. Akun demo
  // bersama memakai cap longgar (DEMO_SESSION_MAX_PER_USER).
  const userRow = db
    .query(`SELECT is_demo FROM users WHERE id = ?`)
    .get(userId) as { is_demo: number } | null;
  const cap =
    userRow?.is_demo === 1 ? DEMO_SESSION_MAX_PER_USER : SESSION_MAX_PER_USER;
  db.query(
    `DELETE FROM sessions
     WHERE user_id = ? AND token_hash IN (
       SELECT token_hash FROM sessions WHERE user_id = ?
       ORDER BY created_at DESC, rowid DESC
       LIMIT -1 OFFSET ?
     )`,
  ).run(userId, userId, cap);
  return token;
}

/** Elysia memberikan headers sebagai record biasa; helper ini menerima keduanya. */
export type HeaderLike = Headers | Record<string, string | undefined>;

/** Cabut satu sesi dari token plaintext (dipakai rotasi token). */
export function destroySessionToken(token: string): void {
  db.query(`DELETE FROM sessions WHERE token_hash = ?`).run(
    hashSessionToken(token),
  );
}

export function destroySession(headers: HeaderLike): void {
  const token = tokenFrom(headers);
  if (token) destroySessionToken(token);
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
    db.query(`DELETE FROM sessions WHERE user_id = ? AND token_hash != ?`).run(
      userId,
      hashSessionToken(exceptToken),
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
  // Production hanya menerima __Host-sid (UNIDA-511): cookie sid polos
  // bisa ditanam subdomain lain. Nama polos hanya untuk dev/test HTTP.
  // Tanpa decodeURIComponent: token kita hanya [A-Za-z0-9_-], dan input rusak
  // seperti "sid=%E0%A4%A" tidak boleh melempar URIError (→ 500 tanpa login).
  const m =
    raw.match(new RegExp(`(?:^|;\\s*)${HOST_COOKIE_NAME}=([^;]+)`)) ??
    (isProduction() ? null : raw.match(/(?:^|;\s*)sid=([^;]+)/));
  return m ? m[1].trim() : null;
}

export function currentUser(headers: HeaderLike): UserRow | null {
  const token = tokenFrom(headers);
  if (!token) return null;
  const tokenHash = hashSessionToken(token);
  const row = db
    .query(
      `SELECT token_hash, user_id, created_at, last_seen_at, expires_at FROM sessions WHERE token_hash = ?`,
    )
    .get(tokenHash) as SessionRow | null;
  if (!row) return null;
  const now = Date.now();
  const lastSeen = lastSeenOf(row);
  if (Date.parse(row.expires_at) <= now || now - lastSeen > IDLE_MS) {
    db.query(`DELETE FROM sessions WHERE token_hash = ?`).run(tokenHash);
    return null;
  }
  // Sliding idle: perbarui last_seen_at, ter-throttle agar tidak menulis DB di setiap request.
  if (now - lastSeen >= TOUCH_MIN_INTERVAL_MS) {
    db.query(`UPDATE sessions SET last_seen_at = ? WHERE token_hash = ?`).run(
      new Date(now).toISOString(),
      tokenHash,
    );
  }
  return findUserById(row.user_id);
}

function cookieName(): string {
  return isProduction() ? HOST_COOKIE_NAME : COOKIE_NAME;
}

export function sessionCookie(
  token: string,
  maxAgeSeconds: number = SESSION_TTL_SECONDS,
): string {
  const secure = isProduction() ? "; Secure" : "";
  return `${cookieName()}=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAgeSeconds}${secure}`;
}

/** Cookie penghapus dengan atribut identik terhadap cookie sesi di mode yang sama. */
export function clearSessionCookie(): string {
  const secure = isProduction() ? "; Secure" : "";
  return `${cookieName()}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${secure}`;
}
