/**
 * Blocklist sandi umum untuk sandi akun ASLI (bootstrap admin, ganti
 * sandi, sandi sementara kader). Akun demo tidak punya sandi masuk
 * (hash seed acak sekali pakai, masuk lewat Login Demo), jadi tidak ada
 * lagi resolusi sandi seed dari env (dulu DEMO_PASSWORD/BIDAN_PASSWORD
 * dst. di demoPassword.ts, dihapus UNIDA-523 karena dead code menyesatkan).
 */
const COMMON_PASSWORD_BLOCKLIST = new Set([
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
  return COMMON_PASSWORD_BLOCKLIST.has(password.trim().toLowerCase());
}
