/**
 * Penilaian pertumbuhan balita (domain backend — frontend hanya me-render).
 *
 * Aturan bahasa posyandu (N/T pada KMS), BUKAN diagnosis:
 * - berat naik                 → oke (green)
 * - berat tetap / tidak naik   → perlu perhatian (amber)
 * - berat turun                → bahaya (red), perlu tindak lanjut bidan
 * - penanda BGM dari sumber    → bahaya (red) — penanda sumber, verifikasi bidan
 * Penimbangan pertama tidak bisa dinilai trennya (grey).
 */

export type GrowthTone = "green" | "amber" | "red" | "grey";

export interface GrowthAssessment {
  tone: GrowthTone;
  label: string;
  detail: string;
  delta_kg: number | null;
}

export interface MeasurementLike {
  weight_kg: number | string;
  status_marker_from_source?: string | null;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function assessMeasurement(
  m: MeasurementLike,
  prev: MeasurementLike | null | undefined,
): GrowthAssessment {
  const w = Number(m.weight_kg);
  if (m.status_marker_from_source === "BGM") {
    return {
      tone: "red",
      label: "Bahaya · BGM",
      detail:
        "Penanda BGM dari sumber data — perlu diverifikasi bidan, bukan label diagnosis sistem.",
      delta_kg: prev ? round2(w - Number(prev.weight_kg)) : null,
    };
  }
  if (!prev) {
    return {
      tone: "grey",
      label: "Penimbangan pertama",
      detail:
        "Belum ada pembanding — tren baru terlihat di penimbangan berikutnya.",
      delta_kg: null,
    };
  }
  const delta = round2(w - Number(prev.weight_kg));
  if (delta > 0) {
    return {
      tone: "green",
      label: "Oke · Berat naik",
      detail: `Naik ${delta.toFixed(2)} kg dari penimbangan sebelumnya.`,
      delta_kg: delta,
    };
  }
  if (delta === 0) {
    return {
      tone: "amber",
      label: "Perlu perhatian · Tidak naik",
      detail:
        "Berat tetap dari penimbangan sebelumnya — pantau bulan ini, jadwalkan tindak lanjut.",
      delta_kg: delta,
    };
  }
  return {
    tone: "red",
    label: "Bahaya · Berat turun",
    detail: `Turun ${Math.abs(delta).toFixed(2)} kg dari penimbangan sebelumnya — perlu tindak lanjut bidan.`,
    delta_kg: delta,
  };
}

/** Tempelkan `assessment` + `delta_kg` ke setiap penimbangan (urutan kronologis). */
export function assessMeasurements<T extends MeasurementLike>(
  measurements: T[],
): (T & { assessment: GrowthAssessment })[] {
  return measurements.map((m, i) => ({
    ...m,
    assessment: assessMeasurement(m, i > 0 ? measurements[i - 1] : null),
  }));
}

export interface AttentionInput {
  measurements: MeasurementLike[];
  immunizations: { dose_status: string }[];
  hasActiveTask: boolean;
  hasActiveReferral: boolean;
}

/**
 * Alasan "Perlu Perhatian" untuk satu balita — dihitung backend,
 * frontend cukup menampilkan daftar alasan ini apa adanya.
 */
export function attentionReasons(input: AttentionInput): string[] {
  const reasons: string[] = [];
  if (input.hasActiveTask) reasons.push("Ada tugas kunjungan aktif bulan ini");
  if (input.hasActiveReferral)
    reasons.push("Ada rujukan aktif yang sedang berjalan");
  const ms = input.measurements;
  if (ms.length > 0 && ms[ms.length - 1].status_marker_from_source === "BGM") {
    reasons.push("Penanda BGM pada penimbangan terakhir (dari sumber)");
  }
  if (ms.length >= 2) {
    const a = assessMeasurement(ms[ms.length - 1], ms[ms.length - 2]);
    if (a.tone === "amber")
      reasons.push("Berat tidak naik pada penimbangan terakhir");
    else if (
      a.tone === "red" &&
      ms[ms.length - 1].status_marker_from_source !== "BGM"
    )
      reasons.push("Berat turun pada penimbangan terakhir");
  }
  const missed = input.immunizations.filter(
    (i) => i.dose_status === "MISSED",
  ).length;
  if (missed > 0) reasons.push(`${missed} imunisasi terlewat menurut catatan`);
  return reasons;
}

export function immunizationCounts(immunizations: { dose_status: string }[]): {
  given: number;
  missed: number;
  due: number;
  total: number;
} {
  return {
    given: immunizations.filter((i) => i.dose_status === "GIVEN").length,
    missed: immunizations.filter((i) => i.dose_status === "MISSED").length,
    due: immunizations.filter((i) => i.dose_status === "DUE").length,
    total: immunizations.length,
  };
}
