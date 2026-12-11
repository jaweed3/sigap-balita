/**
 * Field kesehatan opsional profil balita (issue #4) — murni, client & server.
 * Semua opsional: hanya diisi bila memang tercatat/diperiksa. Bukan syarat
 * pendaftaran dan tidak pernah ditebak dari teks lain.
 */
export const BLOOD_TYPES = ["A", "B", "AB", "O"] as const;
export type BloodType = (typeof BLOOD_TYPES)[number];

export const MAX_HEALTH_TEXT = 200;

/** "ab"/" o " → "AB"/"O"; selain A/B/AB/O → null. */
export function normalizeBloodType(raw: unknown): BloodType | null {
  if (typeof raw !== "string") return null;
  const v = raw.trim().toUpperCase();
  return (BLOOD_TYPES as readonly string[]).includes(v)
    ? (v as BloodType)
    : null;
}

/**
 * Teks kesehatan bebas (riwayat penyakit/alergi): trim + rapikan spasi,
 * kosong → null (belum tercatat), potong maksimal `max` karakter.
 * Mengembalikan null juga untuk input non-string.
 */
export function sanitizeOptionalHealthText(
  raw: unknown,
  max: number = MAX_HEALTH_TEXT,
): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw.trim().replace(/\s+/g, " ").slice(0, max).trim();
  return cleaned.length > 0 ? cleaned : null;
}
