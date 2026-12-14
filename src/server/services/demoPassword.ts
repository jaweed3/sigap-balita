import { randomUUID } from "node:crypto";

/**
 * Kata sandi akun demo hasil seed (bidan/kader1/kader2).
 *
 * - `DEMO_PASSWORD` ter-set → dipakai apa adanya (semua mode).
 * - Tidak ter-set + non-production → `demo1234` untuk demo lokal/CI.
 * - Tidak ter-set + production → digenerate acak; pemanggil wajib mencatat
 *   nilai sekali (log seed) agar operator bisa login pertama lalu mengganti
 *   kata sandinya lewat Pengaturan → Ganti kata sandi. Dengan begitu image
 *   production tidak pernah membawa kredensial publik yang diketahui semua
 *   orang dari README.
 */
export const DEMO_PASSWORD_DEV_DEFAULT = "demo1234";

export interface SeedPassword {
  password: string;
  generated: boolean;
}

export function resolveSeedPassword(
  env: Record<string, string | undefined> = process.env,
  generateRandom: () => string = () =>
    randomUUID().replace(/-/g, "").slice(0, 20),
): SeedPassword {
  const fromEnv = env.DEMO_PASSWORD?.trim() ?? "";
  if (fromEnv) return { password: fromEnv, generated: false };
  if (env.NODE_ENV === "production") {
    return { password: generateRandom(), generated: true };
  }
  return { password: DEMO_PASSWORD_DEV_DEFAULT, generated: false };
}
