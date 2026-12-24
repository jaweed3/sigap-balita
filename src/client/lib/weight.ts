/**
 * Field berat badan terstruktur di form hasil kader (UNIDA-518).
 * Nilai dikirim sebagai weight_kg numerik ke API hasil kunjungan
 * (kolom visit_outcomes.weight_kg di server), bukan diselipkan
 * sebagai teks di catatan.
 */

/** Berat balita masuk akal: di atas 0 dan tidak lebih dari 35 kg. */
export function parseWeightKg(input: string): {
  kg: number | null;
  error: string;
} {
  const text = input.trim().replace(",", ".");
  if (!text) return { kg: null, error: "" };
  const kg = Number(text);
  if (!Number.isFinite(kg) || kg <= 0 || kg > 35) {
    return {
      kg: null,
      error: "Berat belum masuk akal — isi dalam kg, contoh 8,5.",
    };
  }
  return { kg: Math.round(kg * 100) / 100, error: "" };
}
