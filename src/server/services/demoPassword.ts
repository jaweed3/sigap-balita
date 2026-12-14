import { randomUUID } from "node:crypto";

/**
 * Kata sandi awal akun seed (bidan/kader1/kader2).
 *
 * - Per-akun via `BIDAN_PASSWORD` / `KADER1_PASSWORD` / `KADER2_PASSWORD`,
 *   atau bersama via `DEMO_PASSWORD` (backward-compat untuk demo/CI).
 * - Tanpa env + non-production → `demo1234` untuk demo lokal/CI.
 * - Tanpa env + production → digenerate acak **terpisah per akun**; pemanggil
 *   wajib mencatat nilai sekali (log seed) agar operator bisa login pertama
 *   lalu menggantinya lewat Pengaturan → Ganti kata sandi. Akun hasil
 *   generate ditandai `must_change_password` di seed.
 * - Di production, sandi dari env divalidasi: minimal 8 karakter dan tidak
 *   masuk blocklist sandi umum — gagal berarti seed melempar error dan
 *   server menolak start (fail-closed), bukan jalan dengan kredensial
 *   publik yang diketahui dari README.
 */
export const DEMO_PASSWORD_DEV_DEFAULT = "demo1234";
export const SEED_PASSWORD_MIN_LENGTH = 8;

const PROD_PASSWORD_BLOCKLIST = new Set([
  "demo1234",
  "password",
  "password123",
  "12345678",
  "123456789",
  "1234567890",
  "qwerty123",
  "admin123",
  "sigap123",
  "posyandu123",
  "bidan123",
  "kader123",
  "letmein123",
  "changeme1",
]);

export function isBlocklistedSeedPassword(password: string): boolean {
  return PROD_PASSWORD_BLOCKLIST.has(password.trim().toLowerCase());
}

export interface SeedPassword {
  password: string;
  generated: boolean;
}

export interface SeedPasswords {
  bidan: SeedPassword;
  kader1: SeedPassword;
  kader2: SeedPassword;
}

type EnvLike = Record<string, string | undefined>;

function assertProductionEnvPassword(label: string, password: string): void {
  if (password.length < SEED_PASSWORD_MIN_LENGTH) {
    throw new Error(
      `[seed] Kata sandi awal ${label} dari environment terlalu pendek untuk production (minimal ${SEED_PASSWORD_MIN_LENGTH} karakter). Perbaiki ${label} lalu mulai ulang server.`,
    );
  }
  if (isBlocklistedSeedPassword(password)) {
    throw new Error(
      `[seed] Kata sandi awal ${label} dari environment masuk daftar sandi umum dan tidak boleh dipakai di production. Ganti dengan sandi unik yang kuat lalu mulai ulang server.`,
    );
  }
}

export function resolveSeedPasswords(
  env: EnvLike = process.env,
  generateRandom: () => string = () =>
    randomUUID().replace(/-/g, "").slice(0, 20),
): SeedPasswords {
  const production = env.NODE_ENV === "production";
  const shared = env.DEMO_PASSWORD?.trim() ?? "";

  const resolveOne = (
    label: string,
    perAccountEnv: string | undefined,
    seenGenerated: Set<string>,
  ): SeedPassword => {
    const own = perAccountEnv?.trim() ?? "";
    const fromEnv = own || shared;
    if (fromEnv) {
      if (production) assertProductionEnvPassword(label, fromEnv);
      return { password: fromEnv, generated: false };
    }
    if (production) {
      let candidate = generateRandom();
      // Tiap akun wajib beda (kader terkompromi tidak boleh = bidan).
      // Percobaan dibatasi agar stub generator di test tidak menggantung.
      for (
        let attempt = 0;
        attempt < 5 && seenGenerated.has(candidate);
        attempt++
      ) {
        candidate = generateRandom();
      }
      seenGenerated.add(candidate);
      return { password: candidate, generated: true };
    }
    return { password: DEMO_PASSWORD_DEV_DEFAULT, generated: false };
  };

  const seenGenerated = new Set<string>();
  return {
    bidan: resolveOne("bidan", env.BIDAN_PASSWORD, seenGenerated),
    kader1: resolveOne("kader1", env.KADER1_PASSWORD, seenGenerated),
    kader2: resolveOne("kader2", env.KADER2_PASSWORD, seenGenerated),
  };
}

/**
 * Kompatibilitas API lama: satu sandi bersama (semantik akun bidan).
 * Dipakai test konfigurasi lama; jalur seed memakai resolveSeedPasswords.
 */
export function resolveSeedPassword(
  env: EnvLike = process.env,
  generateRandom: () => string = () =>
    randomUUID().replace(/-/g, "").slice(0, 20),
): SeedPassword {
  return resolveSeedPasswords(env, generateRandom).bidan;
}
