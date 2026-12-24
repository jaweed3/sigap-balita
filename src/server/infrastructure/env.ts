/**
 * Mode demo untuk lomba/uji coba: **default hidup** (termasuk production)
 * supaya instance lomba langsung bisa dibuka juri tanpa konfigurasi.
 * Set `DEMO_ENABLED=false` untuk mematikan total (endpoint demo-login &
 * daftar akun demo) saat production asli sudah dipakai pengguna nyata.
 * Reset data demo tetap terpisah: di production route-nya mati kecuali
 * `ENABLE_DEMO_RESET=1` (lihat http/bidan/demo.routes.ts).
 */
export function isDemoEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return env.DEMO_ENABLED?.trim().toLowerCase() !== "false";
}

/**
 * Mode production yang fail-closed (UNIDA-512): NODE_ENV kosong/tidak
 * dikenal dianggap production, sehingga `bun start` manual tanpa env
 * tidak mematikan diam-diam CSRF, cookie Secure/__Host-, HSTS, dan
 * pengaman reset demo. Pengembangan lokal wajib eksplisit:
 * NODE_ENV=development (script `bun run dev` sudah menyetelnya).
 */
export function isProductionEnv(
  env: Record<string, string | undefined> = process.env,
): boolean {
  const value = env.NODE_ENV?.trim().toLowerCase();
  return value !== "development" && value !== "test";
}
