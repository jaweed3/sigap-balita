export const REVEAL_MS = 650;

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/** Nama sapaan dari display_name: buang label demo "(sintetis)" dan
 * sapaan peran di depan ("Kader Sari" → "Sari"). */
export function greetingName(displayName: string): string {
  const clean = displayName
    .replace(/\s*\(sintetis\)\s*/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (/^bidan penanggung jawab$/i.test(clean)) return "Bu Bidan";
  const role = clean.match(/^(kader|bidan)\s+(.+)$/i);
  return role ? role[2] : clean || "kamu";
}

/** Normalisasi pencocokan aksi: tanpa huruf besar/kecil & tanpa aksen. */
export function normalizeForSearch(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .replace(/\s+/g, " ");
}
