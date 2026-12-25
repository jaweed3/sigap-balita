import type { MotherBotContext } from "@server/modules/messages/domain/parentBot/context";
import {
  bu,
  motherChildName,
} from "@server/modules/messages/domain/parentBot/context";
import {
  ageMonthsFractional,
  parseIsoDate,
} from "@server/modules/messages/domain/parentBot/dates";
import { immunizationSummaryText } from "@server/modules/messages/domain/parentBot/immunizations";

// Batas kewajaran balita untuk data yang BOLEH dibacakan bot ke ibu. Record
// di luar batas (mis. umur 136 tahun, BB 120 kg) tidak ditampilkan sebagai
// fakta — ibu diarahkan verifikasi ke bidan. Ini filter tampilan, bukan
// klasifikasi gizi dan bukan koreksi data sumber.
const MAX_BALITA_AGE_MONTHS = 72;
const MIN_PLAUSIBLE_WEIGHT_KG = 0.5;
const MAX_PLAUSIBLE_WEIGHT_KG = 40;
const MIN_PLAUSIBLE_HEIGHT_CM = 35;
const MAX_PLAUSIBLE_HEIGHT_CM = 140;

export function isPlausibleWeightKg(v?: number | null): v is number {
  return (
    typeof v === "number" &&
    Number.isFinite(v) &&
    v > MIN_PLAUSIBLE_WEIGHT_KG &&
    v <= MAX_PLAUSIBLE_WEIGHT_KG
  );
}

export function isPlausibleHeightCm(v?: number | null): v is number {
  return (
    typeof v === "number" &&
    Number.isFinite(v) &&
    v >= MIN_PLAUSIBLE_HEIGHT_CM &&
    v <= MAX_PLAUSIBLE_HEIGHT_CM
  );
}

/**
 * Penimbangan inti masuk akal untuk balita: BB dalam rentang wajar, tanggal
 * ukur nyata & tidak di masa depan (bila todayIso diketahui), dan — bila
 * tanggal lahir record diketahui — umur saat ukur dalam rentang balita.
 * Tinggi yang ngawur tidak menggugurkan BB; cukup tidak ditampilkan.
 */
export function latestWeightIsPresentable(ctx: MotherBotContext): boolean {
  if (!isPlausibleWeightKg(ctx.latestWeightKg)) return false;
  const measured = parseIsoDate(ctx.latestMeasuredDate);
  if (ctx.latestMeasuredDate != null && !measured) return false;
  if (measured) {
    const today = parseIsoDate(ctx.todayIso);
    if (today && measured.utc > today.utc) return false;
    if (ctx.dateOfBirth != null) {
      const dob = parseIsoDate(ctx.dateOfBirth);
      if (!dob || dob.utc > measured.utc) return false;
      const age = ageMonthsFractional(dob, measured);
      if (age < 0 || age > MAX_BALITA_AGE_MONTHS) return false;
    }
  }
  return true;
}

function previousWeightIsPresentable(ctx: MotherBotContext): boolean {
  const latestWeight = ctx.latestWeightKg;
  const previousWeight = ctx.previousWeightKg;
  if (!latestWeightIsPresentable(ctx)) return false;
  if (latestWeight == null || !isPlausibleWeightKg(previousWeight))
    return false;
  const latest = parseIsoDate(ctx.latestMeasuredDate);
  const previous = parseIsoDate(ctx.previousMeasuredDate);
  if (!latest || !previous || previous.utc >= latest.utc) return false;
  if (ctx.dateOfBirth != null) {
    const dob = parseIsoDate(ctx.dateOfBirth);
    if (!dob || dob.utc > previous.utc) return false;
    const age = ageMonthsFractional(dob, previous);
    if (age < 0 || age > MAX_BALITA_AGE_MONTHS) return false;
  }
  // Selisih antarpenimbangan >10 kg (= hampir pasti salah input, mis. 120 kg)
  // tidak dibacakan sebagai perbandingan.
  return Math.abs(latestWeight - previousWeight) <= 10;
}

export const IMPLAUSIBLE_MEASUREMENT_TEXT =
  "catatan timbang terakhir tidak terbaca dengan wajar dan tidak kami tampilkan";

export function measurementDetailText(ctx: MotherBotContext): string {
  if (ctx.latestWeightKg == null) {
    return `Belum ada catatan timbang untuk ${motherChildName(ctx)}.`;
  }
  if (!latestWeightIsPresentable(ctx)) {
    return `Catatan timbang terakhir ${motherChildName(ctx)} ${IMPLAUSIBLE_MEASUREMENT_TEXT}.`;
  }
  const parts = [
    `${ctx.latestWeightKg} kg${ctx.latestMeasuredDate ? ` pada ${ctx.latestMeasuredDate}` : ""}`,
  ];
  if (isPlausibleHeightCm(ctx.latestHeightCm))
    parts.push(`tinggi ${ctx.latestHeightCm} cm`);
  if (previousWeightIsPresentable(ctx)) {
    const latestWeight = ctx.latestWeightKg;
    const previousWeight = ctx.previousWeightKg;
    if (latestWeight != null && previousWeight != null) {
      const delta = Number((latestWeight - previousWeight).toFixed(1));
      parts.push(
        `sebelumnya ${previousWeight} kg${ctx.previousMeasuredDate ? ` pada ${ctx.previousMeasuredDate}` : ""} (selisih ${delta} kg)`,
      );
    }
  }
  return parts.join("; ");
}

export function thisMonthText(ctx: MotherBotContext): string | null {
  if (ctx.latestWeightKg == null || !latestWeightIsPresentable(ctx))
    return null;
  if (ctx.measuredThisMonth === true)
    return "Bulan ini sudah tercatat ditimbang.";
  if (ctx.measuredThisMonth === false)
    return "Bulan ini belum ada catatan timbang.";
  return null;
}

/**
 * Ringkasan status untuk pertanyaan "status anak saya / apakah normal?".
 * Sengaja TIDAK menilai normal/tidak dan tidak menyebut kategori gizi:
 * hanya fakta tercatat (timbang terakhir + imunisasi) dan arahan verifikasi
 * langsung ke bidan di posyandu/pustu (otoritas klinis tetap di bidan).
 */
export function statusText(ctx: MotherBotContext): string {
  const lines = [
    `${bu(ctx)}, saya tidak bisa menilai ${motherChildName(ctx)} normal atau tidak lewat chat. Berikut catatan terakhir ${motherChildName(ctx)} di posyandu:`,
    `• Penimbangan: ${measurementDetailText(ctx)}`,
  ];
  const month = thisMonthText(ctx);
  if (month) lines.push(`• ${month}`);
  lines.push(`• Imunisasi: ${immunizationSummaryText(ctx)}.`);
  if (ctx.scheduleLabel) lines.push(`• Jadwal posyandu: ${ctx.scheduleLabel}.`);
  lines.push(
    `Untuk memastikan pertumbuhan ${motherChildName(ctx)} sesuai usia, silakan datang ke posyandu/pustu dan bawa Buku KIA${ctx.bidanName ? ` — Bidan ${ctx.bidanName} akan membantu memeriksa kembali` : ""}.`,
  );
  return lines.join("\n");
}
