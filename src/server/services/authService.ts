import { nowIso } from "../infrastructure/db";
import {
  createSession,
  destroyOtherSessions,
  tokenFrom,
  type HeaderLike,
} from "../infrastructure/session";
import {
  findUserById,
  findUserByUsername,
  toPublicUser,
  updateUserPassword,
  type UserRow,
} from "../repositories/users";

/**
 * Throttle login per username (in-memory per proses).
 *
 * Aplikasi ini satu proses penulis SQLite (lihat README/deployment), jadi
 * counter di memori cukup untuk menahan brute-force online: 5 kegagalan
 * dalam 10 menit mengunci username itu selama 10 menit. Konsekuensinya
 * restart proses mereset counter — diterima secara sadar; kata sandi tetap
 * diverifikasi terhadap hash argon2 (Bun.password).
 */
export const LOGIN_MAX_FAILURES = 5;
const LOGIN_WINDOW_MS = 10 * 60 * 1000;
const LOGIN_LOCK_MS = 10 * 60 * 1000;

interface LoginAttemptState {
  failures: number;
  firstFailureAt: number;
  lockedUntil: number;
}

const loginAttempts = new Map<string, LoginAttemptState>();

function attemptKey(username: string): string {
  return username.trim().toLowerCase();
}

/** Sisa kunci (ms) bila username sedang terkunci; kedaluwarsa dibersihkan. */
function lockedForMs(key: string, now: number): number {
  const state = loginAttempts.get(key);
  if (!state) return 0;
  if (state.lockedUntil > now) return state.lockedUntil - now;
  if (now - state.firstFailureAt > LOGIN_WINDOW_MS) {
    loginAttempts.delete(key);
  }
  return 0;
}

function recordFailure(key: string, now: number): void {
  const state = loginAttempts.get(key);
  if (!state || now - state.firstFailureAt > LOGIN_WINDOW_MS) {
    loginAttempts.set(key, {
      failures: 1,
      firstFailureAt: now,
      lockedUntil: 0,
    });
    return;
  }
  state.failures += 1;
  if (state.failures >= LOGIN_MAX_FAILURES) {
    state.lockedUntil = now + LOGIN_LOCK_MS;
  }
}

export type LoginResult =
  | { ok: true; user: UserRow; token: string }
  | { ok: false; reason: "invalid" }
  | { ok: false; reason: "locked"; retryAfterSec: number };

export async function login(
  username: string,
  password: string,
): Promise<LoginResult> {
  const key = attemptKey(username);
  const now = Date.now();
  const lockedMs = lockedForMs(key, now);
  if (lockedMs > 0) {
    return {
      ok: false,
      reason: "locked",
      retryAfterSec: Math.ceil(lockedMs / 1000),
    };
  }
  const user = findUserByUsername(username);
  const ok = user
    ? await Bun.password.verify(password, user.password_hash)
    : false;
  if (!user || !ok) {
    recordFailure(key, now);
    return { ok: false, reason: "invalid" };
  }
  loginAttempts.delete(key);
  return { ok: true, user, token: createSession(user.id) };
}

export const PASSWORD_MIN_LENGTH = 8;

export type ChangePasswordResult =
  { ok: true } | { ok: false; status: number; error: string };

/**
 * Ganti kata sandi milik pengguna yang sedang login: wajib kata sandi
 * saat ini benar, kata sandi baru minimal 8 karakter dan berbeda.
 * Sesi lain milik pengguna ini diputus; sesi peminta tetap hidup.
 */
export async function changePassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
  headers: HeaderLike,
): Promise<ChangePasswordResult> {
  if (newPassword.length < PASSWORD_MIN_LENGTH) {
    return {
      ok: false,
      status: 400,
      error: `Kata sandi baru minimal ${PASSWORD_MIN_LENGTH} karakter.`,
    };
  }
  if (newPassword === currentPassword) {
    return {
      ok: false,
      status: 400,
      error: "Kata sandi baru harus berbeda dari kata sandi saat ini.",
    };
  }
  const user = findUserById(userId);
  if (!user) return { ok: false, status: 401, error: "Belum login" };
  const ok = await Bun.password.verify(currentPassword, user.password_hash);
  if (!ok) {
    return {
      ok: false,
      status: 401,
      error: "Kata sandi saat ini salah.",
    };
  }
  const hash = await Bun.password.hash(newPassword);
  updateUserPassword(user.id, hash, nowIso());
  destroyOtherSessions(user.id, tokenFrom(headers));
  return { ok: true };
}

export { toPublicUser };
export type { UserRow };
