import { createHash } from "node:crypto";
import { db } from "@server/infrastructure/db";
import { logger } from "@server/infrastructure/logger";
import { audit } from "@server/modules/shared/repository/audit";
import type { UserRow } from "@server/modules/users/repository/users";

/**
 * Throttle login persisten (tabel login_attempts) — kunci: (identifier+IP)
 * untuk akun dan IP global yang lebih longgar. 5 kegagalan / 10 menit
 * mengunci pasangan itu 10 menit; IP global 30 kegagalan / 10 menit.
 * Counter di DB bertahan melewati restart proses (single-writer SQLite),
 * dan baris kedaluwarsa dibersihkan oportunistik — tidak tumbuh tanpa batas.
 * Kunci hanya menyimpan SHA-256 dari identifier+IP, bukan data mentahnya.
 */
export const LOGIN_MAX_FAILURES = 5;
export const LOGIN_IP_MAX_FAILURES = 30;
export const LOGIN_WINDOW_MS = 10 * 60 * 1000;
export const LOGIN_LOCK_MS = 10 * 60 * 1000;

/** Hash argon2id dummy: user tidak ada tetap membayar biaya verifikasi yang sama (anti user-enumeration via timing). */
export const DUMMY_PASSWORD_HASH =
  "$argon2id$v=19$m=65536,t=2,p=1$RhfQxg8w3evIY3f/sAHUjnYR0Wohurt0czSOcKS0ikg$qbaeuwol2wLKw/Av8j0oznx7j/bNSgYOcCMqW9w1DqY";

export function attemptKey(username: string): string {
  return username.trim().toLowerCase();
}

export function sha256Hex(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

interface AttemptRow {
  failures: number;
  first_at_ms: number;
  locked_until_ms: number;
}

function attemptRow(keyHash: string): AttemptRow | null {
  return (
    (db
      .query(
        `SELECT failures, first_at_ms, locked_until_ms FROM login_attempts WHERE key_hash = ?`,
      )
      .get(keyHash) as AttemptRow | null) ?? null
  );
}

export function pruneAttempts(now: number): void {
  db.query(
    `DELETE FROM login_attempts WHERE locked_until_ms <= ? AND first_at_ms < ?`,
  ).run(now, now - LOGIN_WINDOW_MS);
}

/** Sisa kunci (ms) bila kunci sedang terkunci; kedaluwarsa dibersihkan. */
export function lockedForMs(keyHash: string, now: number): number {
  const row = attemptRow(keyHash);
  if (!row) return 0;
  if (row.locked_until_ms > now) return row.locked_until_ms - now;
  if (now - row.first_at_ms > LOGIN_WINDOW_MS) {
    db.query(`DELETE FROM login_attempts WHERE key_hash = ?`).run(keyHash);
  }
  return 0;
}

/** Catat satu kegagalan; kembalikan true tepat pada transisi menjadi terkunci. */
export function recordFailure(
  keyHash: string,
  now: number,
  maxFailures: number,
): boolean {
  const row = attemptRow(keyHash);
  if (!row || now - row.first_at_ms > LOGIN_WINDOW_MS) {
    db.query(
      `INSERT INTO login_attempts (key_hash, failures, first_at_ms, locked_until_ms)
       VALUES (?, 1, ?, 0)
       ON CONFLICT(key_hash) DO UPDATE SET failures = 1, first_at_ms = excluded.first_at_ms, locked_until_ms = 0`,
    ).run(keyHash, now);
    return false;
  }
  const failures = row.failures + 1;
  const lockedUntil =
    failures >= maxFailures ? now + LOGIN_LOCK_MS : row.locked_until_ms;
  db.query(
    `UPDATE login_attempts SET failures = ?, locked_until_ms = ? WHERE key_hash = ?`,
  ).run(failures, lockedUntil, keyHash);
  return lockedUntil > now && row.locked_until_ms <= now;
}

export function clearAttempts(keyHash: string): void {
  db.query(`DELETE FROM login_attempts WHERE key_hash = ?`).run(keyHash);
}

/**
 * Audit event auth. Kegagalan audit tidak boleh menggagalkan auth itu
 * sendiri — cukup dicatat sebagai warning server.
 */
export function auditAuth(input: {
  action: string;
  user?: UserRow | null;
  identifier?: string;
  ip?: string;
  payload?: Record<string, unknown>;
}): void {
  try {
    const user = input.user ?? null;
    audit({
      posyandu_id: user?.posyandu_id ?? null,
      actor_type: user ? (user.role === "BIDAN" ? "MIDWIFE" : "KADER") : "ANON",
      actor_id: user?.id ?? null,
      entity_type: "auth",
      entity_id: user?.id ?? null,
      action: input.action,
      payload: {
        ip: input.ip?.slice(0, 64) ?? "unknown",
        ...(input.identifier
          ? {
              identifier_hash: sha256Hex(
                input.identifier.trim().toLowerCase(),
              ).slice(0, 16),
            }
          : {}),
        ...(input.payload ?? {}),
      },
    });
  } catch (e) {
    logger.warn({ err: e }, "[auth] audit event gagal dicatat");
  }
}

/** Audit logout dari route (route yang memegang headers & sesi). */
export function auditLogout(user: UserRow | null, ip?: string): void {
  if (user) auditAuth({ action: "LOGOUT", user, ip });
}
