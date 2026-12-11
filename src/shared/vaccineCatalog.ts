/**
 * Katalog antigen per posyandu (murni, dipakai client & server).
 *
 * Daftar bawaan mengikuti nama antigen di register/impor saat ini
 * (HB0, BCG, OPV, DPT-HB-Hib, PCV, RV, IPV, MR + dosis sebagai bagian nama,
 * mis. "DPT-HB-Hib 2") — konvensi yang sama dengan data impor dan
 * `immunizations.antigen`, supaya catatan lama dan baru tidak bercampur.
 * Posyandu dapat mengatur daftarnya sendiri (disimpan di
 * `posyandu.scan_config.antigens`); resolusi selalu jatuh ke daftar bawaan
 * bila konfigurasi kosong/invalid.
 */
export const DEFAULT_ANTIGENS: readonly string[] = [
  "HB0",
  "BCG",
  "OPV1",
  "OPV2",
  "OPV3",
  "OPV4",
  "DPT-HB-Hib1",
  "DPT-HB-Hib2",
  "DPT-HB-Hib3",
  "DPT-HB-Hib Booster",
  "PCV1",
  "PCV2",
  "PCV3",
  "RV1",
  "RV2",
  "RV3",
  "IPV1",
  "IPV2",
  "MR1",
  "MR2",
];

export const MAX_ANTIGENS = 40;

/** Satu nama antigen masuk akal: 2–40 karakter huruf/digit/spasi/-/+/. */
export function isPlausibleAntigen(name: unknown): name is string {
  if (typeof name !== "string") return false;
  const n = name.trim().replace(/\s+/g, " ");
  return (
    n.length >= 2 && n.length <= 40 && /^[A-Za-z0-9][A-Za-z0-9\s\-+.]*$/.test(n)
  );
}

/**
 * Normalisasi daftar antigen dari input bidan: trim, rapikan spasi,
 * dedupe case-insensitive (pertahankan penulisan pertama). Mengembalikan
 * null bila ada satu pun entri invalid atau jumlah di luar 1..MAX_ANTIGENS —
 * pemanggil menampilkan error, bukan menyimpan katalog setengah rusak.
 */
export function normalizeAntigenList(raw: unknown): string[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_ANTIGENS)
    return null;
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (!isPlausibleAntigen(item)) return null;
    const cleaned = item.trim().replace(/\s+/g, " ");
    const key = cleaned.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(cleaned);
    }
  }
  return out.length > 0 ? out : null;
}

/** Antigen kanonik dari katalog untuk input bebas (case-insensitive), atau null. */
export function matchCatalogAntigen(
  catalog: readonly string[],
  raw: unknown,
): string | null {
  if (typeof raw !== "string") return null;
  const wanted = raw.trim().replace(/\s+/g, " ").toLowerCase();
  if (!wanted) return null;
  return catalog.find((a) => a.toLowerCase() === wanted) ?? null;
}

/** Resolusi katalog efektif dari scan_config posyandu (JSON string). */
export function resolveAntigenCatalog(
  scanConfigJson: string | null | undefined,
): string[] {
  try {
    const cfg = JSON.parse(scanConfigJson ?? "{}") as { antigens?: unknown };
    const normalized = normalizeAntigenList(cfg.antigens);
    if (normalized) return normalized;
  } catch {
    /* konfigurasi rusak → daftar bawaan */
  }
  return [...DEFAULT_ANTIGENS];
}
