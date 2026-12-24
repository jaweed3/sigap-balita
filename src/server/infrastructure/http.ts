import type { Role } from "@shared/types";
import { currentUser, type HeaderLike } from "@server/infrastructure/session";
import type { UserRow } from "@server/modules/users/repository/users";

export function errorResponse(status: number, message: string): Response {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { "content-type": "application/json" },
  });
}

/**
 * Mengembalikan UserRow, atau Response error (401/403) yang siap dikembalikan handler.
 * Akun ber-flag `must_change_password` (hasil seed production) hanya boleh
 * mengakses endpoint yang mengizinkan secara eksplisit via opsi di bawah
 * (`/me`, ganti kata sandi) sampai sandi awalnya diganti.
 */
export function requireUser(
  headers: HeaderLike,
  role?: Role,
  opts?: { allowMustChangePassword?: boolean; demo?: boolean },
): UserRow | Response {
  const user = currentUser(headers);
  if (!user) return errorResponse(401, "Belum login");
  if (role && user.role !== role)
    return errorResponse(403, "Tidak berwenang untuk peran ini");
  if (opts?.demo === true && user.is_demo !== 1)
    return errorResponse(403, "Khusus sesi demo.");
  if (opts?.demo === false && user.is_demo === 1)
    return errorResponse(403, "Khusus sesi akun asli (production).");
  if (user.must_change_password === 1 && !opts?.allowMustChangePassword) {
    return errorResponse(
      403,
      "Kata sandi awal wajib diganti terlebih dahulu sebelum melanjutkan.",
    );
  }
  return user;
}
