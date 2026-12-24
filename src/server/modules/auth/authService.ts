import { isBlocklistedSeedPassword } from "@server/modules/shared/domain/passwordBlocklist";
import {
  createSession,
  DEMO_SESSION_TTL_MS,
  REMEMBER_SESSION_TTL_MS,
  destroyOtherSessions,
  destroySessionToken,
  tokenFrom,
  type HeaderLike,
} from "@server/infrastructure/session";
import { nowIso } from "@server/infrastructure/db";
import {
  findDemoUserByUsername,
  findUserById,
  findUserByUsernameOrEmail,
  toPublicUser,
  updateUserPassword,
  type UserRow,
} from "@server/modules/users/repository/users";
import {
  LOGIN_IP_MAX_FAILURES,
  LOGIN_MAX_FAILURES,
  DUMMY_PASSWORD_HASH,
  attemptKey,
  sha256Hex,
  pruneAttempts,
  lockedForMs,
  recordFailure,
  clearAttempts,
  auditAuth,
} from "@server/modules/auth/authThrottle";

export {
  LOGIN_MAX_FAILURES,
  auditLogout,
} from "@server/modules/auth/authThrottle";

export type LoginResult =
  | { ok: true; user: UserRow; token: string }
  | { ok: false; reason: "invalid" }
  | { ok: false; reason: "locked"; retryAfterSec: number };

/**
 * Login production: identifier boleh email atau username. Akun demo
 * ditolak di sini — pintunya khusus `loginDemo` (tanpa kata sandi).
 */
export async function login(
  identifier: string,
  password: string,
  opts?: { remember?: boolean; ip?: string },
): Promise<LoginResult> {
  const ip = opts?.ip?.trim() || "unknown";
  const userKey = sha256Hex(`${attemptKey(identifier)}|${ip.toLowerCase()}`);
  const ipKey = sha256Hex(`ip|${ip.toLowerCase()}`);
  const now = Date.now();
  pruneAttempts(now);
  const lockedMs = Math.max(lockedForMs(userKey, now), lockedForMs(ipKey, now));
  if (lockedMs > 0) {
    return {
      ok: false,
      reason: "locked",
      retryAfterSec: Math.ceil(lockedMs / 1000),
    };
  }
  const user = findUserByUsernameOrEmail(identifier);
  // User hantu / akun demo tetap diverifikasi terhadap hash dummy agar
  // waktu responsnya tidak membedakan akun yang ada dari yang tidak.
  const isRealUser = !!user && user.is_demo !== 1;
  const verified = await Bun.password.verify(
    password,
    isRealUser ? user.password_hash : DUMMY_PASSWORD_HASH,
  );
  const ok = isRealUser && verified;
  if (!user || !ok) {
    const userLockedNow = recordFailure(userKey, now, LOGIN_MAX_FAILURES);
    const ipLockedNow = recordFailure(ipKey, now, LOGIN_IP_MAX_FAILURES);
    auditAuth({
      action: "LOGIN_FAILED",
      user: isRealUser ? user : null,
      identifier,
      ip,
    });
    if (userLockedNow) {
      auditAuth({
        action: "LOGIN_LOCKED",
        user: isRealUser ? user : null,
        identifier,
        ip,
        payload: { scope: "account_ip" },
      });
    }
    if (ipLockedNow) {
      auditAuth({
        action: "LOGIN_LOCKED",
        user: null,
        identifier,
        ip,
        payload: { scope: "ip" },
      });
    }
    return { ok: false, reason: "invalid" };
  }
  clearAttempts(userKey);
  auditAuth({ action: "LOGIN_SUCCESS", user, identifier, ip });
  return {
    ok: true,
    user,
    token: createSession(user.id, {
      ttlMs: opts?.remember ? REMEMBER_SESSION_TTL_MS : undefined,
    }),
  };
}

// --- Login demo (tanpa kata sandi) -----------------------------------------
// Throttle per-IP memakai tabel login_attempts yang sama dengan login
// production (persisten, ter-prune): pintu demo publik tidak boleh jadi
// tempat spam sesi. 20 percobaan gagal dalam 10 menit → kunci 10 menit.
const DEMO_MAX_ATTEMPTS = 20;

function demoAttemptKeyHash(ip: string): string {
  return sha256Hex(`demo-login|${ip.trim().toLowerCase() || "unknown"}`);
}

/**
 * Masuk sebagai akun workspace demo berdasarkan username dari pemilih
 * peran. Server yang memvalidasi: hanya akun `is_demo` di posyandu
 * `kind='demo'` yang bisa lewat sini; kata sandi demo tidak pernah
 * dikirim ke client.
 */
export async function loginDemo(
  username: string,
  ip: string,
): Promise<LoginResult> {
  const keyHash = demoAttemptKeyHash(ip);
  const now = Date.now();
  pruneAttempts(now);
  const lockedMs = lockedForMs(keyHash, now);
  if (lockedMs > 0) {
    return {
      ok: false,
      reason: "locked",
      retryAfterSec: Math.ceil(lockedMs / 1000),
    };
  }
  const user = findDemoUserByUsername(username);
  if (!user) {
    const becameLocked = recordFailure(keyHash, now, DEMO_MAX_ATTEMPTS);
    auditAuth({
      action: "LOGIN_FAILED",
      identifier: username,
      ip,
      payload: { via: "demo" },
    });
    if (becameLocked) {
      auditAuth({
        action: "LOGIN_LOCKED",
        identifier: username,
        ip,
        payload: { via: "demo", scope: "ip" },
      });
    }
    return { ok: false, reason: "invalid" };
  }
  clearAttempts(keyHash);
  auditAuth({
    action: "LOGIN_SUCCESS",
    user,
    identifier: username,
    ip,
    payload: { via: "demo" },
  });
  return {
    ok: true,
    user,
    token: createSession(user.id, { ttlMs: DEMO_SESSION_TTL_MS }),
  };
}

export const PASSWORD_MIN_LENGTH = 8;

export type ChangePasswordResult =
  { ok: true; token: string } | { ok: false; status: number; error: string };

/**
 * Ganti kata sandi milik pengguna yang sedang login: wajib kata sandi
 * saat ini benar, kata sandi baru minimal 8 karakter dan berbeda.
 * Sesi lain milik pengguna ini diputus; sesi peminta **di-putar** —
 * token lama dicabut dan token baru diterbitkan (pemanggil wajib
 * menyetelnya sebagai cookie baru), supaya token yang mungkin bocor
 * ikut mati bersamaan dengan ganti sandi.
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
  if (user.is_demo === 1) {
    return {
      ok: false,
      status: 403,
      error: "Akun demo tidak bisa mengganti kata sandi.",
    };
  }
  if (isBlocklistedSeedPassword(newPassword)) {
    return {
      ok: false,
      status: 400,
      error:
        "Kata sandi baru termasuk sandi yang umum dipakai — pilih yang lebih unik.",
    };
  }
  if (newPassword.trim().toLowerCase() === user.username.toLowerCase()) {
    return {
      ok: false,
      status: 400,
      error: "Kata sandi baru tidak boleh sama dengan username.",
    };
  }
  // Throttle tebakan sandi-saat-ini: sesi yang terbajak tidak bisa menyeka sandi tanpa rem.
  const pwKey = sha256Hex(`pw|${user.id}`);
  const now = Date.now();
  pruneAttempts(now);
  if (lockedForMs(pwKey, now) > 0) {
    return {
      ok: false,
      status: 429,
      error: "Terlalu banyak percobaan kata sandi saat ini. Coba lagi nanti.",
    };
  }
  const ok = await Bun.password.verify(currentPassword, user.password_hash);
  if (!ok) {
    const becameLocked = recordFailure(pwKey, now, LOGIN_MAX_FAILURES);
    auditAuth({
      action: "PASSWORD_CHANGE_FAILED",
      user,
      payload: { via: "change_password" },
    });
    if (becameLocked) {
      auditAuth({
        action: "LOGIN_LOCKED",
        user,
        payload: { via: "change_password", scope: "account" },
      });
    }
    return {
      ok: false,
      status: 401,
      error: "Kata sandi saat ini salah.",
    };
  }
  clearAttempts(pwKey);
  const hash = await Bun.password.hash(newPassword);
  updateUserPassword(user.id, hash, nowIso());
  auditAuth({
    action: "PASSWORD_CHANGED",
    user,
    payload: { via: "change_password" },
  });
  const oldToken = tokenFrom(headers);
  destroyOtherSessions(user.id, oldToken);
  if (oldToken) destroySessionToken(oldToken);
  return { ok: true, token: createSession(user.id) };
}

export { toPublicUser };
export type { UserRow };
