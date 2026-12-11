/**
 * Pemilihan avatar bawaan balita dari data jenis kelamin (issue #10).
 * `sex` kanonik di database adalah "L"/"P", tapi payload lama/varian
 * teks ("Laki-laki"/"Perempuan") tetap dikenali. Sex kosong/tidak dikenal
 * → "neutral" (siluet netral), BUKAN default laki-laki diam-diam.
 * Varian 1/2 dipilih dari nomor alias supaya konsisten antar-layar.
 */
export type AvatarKind = "female1" | "female2" | "male1" | "male2" | "neutral";

export function avatarKindFor(child: {
  sex?: string | null;
  child_alias?: string | null;
}): AvatarKind {
  const s = (child.sex ?? "").trim().toUpperCase();
  const female = s === "P" || s.startsWith("PEREMPUAN") || s === "WANITA";
  const male =
    s === "L" || s === "LELAKI" || s === "PRIA" || s.startsWith("LAKI");
  if (!female && !male) return "neutral";
  const num =
    parseInt(/\d+/.exec(child.child_alias ?? "")?.[0] ?? "0", 10) || 0;
  const second = num % 2 === 0;
  return female ? (second ? "female2" : "female1") : second ? "male2" : "male1";
}
