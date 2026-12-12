const TITLE_TOKENS = new Set([
  "jenderal",
  "jendral",
  "presiden",
  "menteri",
  "gubernur",
  "bupati",
  "walikota",
  "profesor",
  "doktor",
  "insinyur",
  "kolonel",
  "mayor",
  "kapten",
  "letnan",
  "sersan",
  "komandan",
]);

/** Nama tokoh publik Indonesia — jelas bukan nama ibu/balita di register posyandu. */
const FAMOUS_NAMES = new Set([
  "prabowo subianto",
  "joko widodo",
  "megawati soekarnoputri",
  "susilo bambang yudhoyono",
  "abdul haris nasution",
  "jenderal nasution",
  "jendral nasution",
  "soekarno",
  "soeharto",
  "suharto",
  "bacharuddin jusuf habibie",
  "abdurrahman wahid",
  "anies baswedan",
  "ganjar pranowo",
  "gibran rakabuming raka",
  "ahmad yani",
  "sudirman",
  "gatot subroto",
]);

/**
 * Nama masuk akal untuk register balita: hanya huruf/spasi/tanda baca nama,
 * tanpa token gelar/pangkat, dan bukan nama tokoh publik yang jelas-jelas
 * contoh uji/khayalan (mis. "Prabowo Subianto", "Ibu Jenderal Nasution").
 */
export function isPlausibleName(name: unknown): name is string {
  if (typeof name !== "string") return false;
  const n = name.trim().replace(/\s+/g, " ");
  if (n.length < 2 || n.length > 40) return false;
  if (!/^[A-Za-z][A-Za-z .'-]*$/.test(n)) return false;
  const lower = n.toLowerCase();
  if (FAMOUS_NAMES.has(lower)) return false;
  if (
    lower
      .split(/[\s.]+/)
      .filter(Boolean)
      .some((t) => TITLE_TOKENS.has(t))
  )
    return false;
  return true;
}

export function cleanName(raw: string): string | null {
  const cleaned = raw
    .split(/[,;]/)[0]
    .replace(
      /\b(anak|umur|usia|lahir|tanggal|rt|rw|kelamin|jenis|perempuan|laki-laki|laki)\b.*$/i,
      "",
    )
    .trim()
    .replace(/^nya\s+/i, "")
    .replace(/^ibu\s+/i, "")
    .replace(/\s+/g, " ")
    .slice(0, 40)
    .trim();
  if (!cleaned || cleaned.length < 2) return null;
  if (!/[a-zA-Z]/.test(cleaned)) return null;
  return isPlausibleName(cleaned) ? cleaned : null;
}

/** Buang prefiks tutur ("nya Ibu …", "Ibu …") dari nama hasil uraian mana pun. */
export function stripNamePrefixes(v: string): string {
  return v
    .trim()
    .replace(/^nya\s+/i, "")
    .replace(/^ibu\s+/i, "")
    .trim()
    .replace(/\s+/g, " ");
}
