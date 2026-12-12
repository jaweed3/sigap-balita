/**
 * Konteks balasan bot ibu: data yang boleh dibacakan bot dan nama tampilan
 * (ibu/anak) yang dipakai semua perakit teks di subfolder ini.
 */

export interface MotherBotImmunization {
  antigen: string;
  dose_status: string; // GIVEN | DUE | MISSED
  due_date: string | null;
}

export interface MotherBotContext {
  motherName: string | null;
  /** Nama operasional anak (mis. “Adit”) — yang tampil ke ibu. */
  childName?: string | null;
  /** Alias internal BAL-xxx; hanya cadangan bila nama anak kosong. */
  childAlias: string;
  /** Tanggal lahir record (YYYY-MM-DD) untuk validasi kewajaran balita. */
  dateOfBirth?: string | null;
  /** Tanggal hari ini dari pemanggil (YYYY-MM-DD) untuk menolak tanggal masa depan. */
  todayIso?: string | null;
  kaderName?: string | null;
  bidanName?: string | null;
  posyanduName?: string | null;
  /** Label jadwal dari konfigurasi posyandu, bila diatur bidan. */
  scheduleLabel?: string | null;
  latestWeightKg?: number | null;
  latestMeasuredDate?: string | null;
  latestHeightCm?: number | null;
  /** Penimbangan kedua-terbaru, untuk perbandingan faktual (bukan penilaian). */
  previousWeightKg?: number | null;
  previousMeasuredDate?: string | null;
  /** Diisi pemanggil dari periode penimbangan terbaru vs bulan berjalan. */
  measuredThisMonth?: boolean | null;
  immunizations?: MotherBotImmunization[];
}

export const HELP_MENU =
  "Saya bisa membantu:\n" +
  "• Balas 1 — setuju dikunjungi kader di rumah\n" +
  "• Balas 2 — akan datang ke posyandu/pustu\n" +
  '• Tulis "imunisasi" — cek imunisasi anak Ibu\n' +
  '• Tulis "berat anak" — cek hasil timbang terakhir\n' +
  '• Tulis "status anak" — ringkasan timbang & imunisasi terakhir\n' +
  '• Tulis "jadwal posyandu" — jadwal posyandu bulan ini\n' +
  "• Tulis alasan bila perlu jadwal ulang\n" +
  "Pertanyaan data otomatis dibatasi 3 kali / 24 jam.\n" +
  "Untuk darurat, segera ke puskesmas/IGD terdekat.";

export function bu(ctx: MotherBotContext): string {
  return ctx.motherName?.trim() ? `Bu ${ctx.motherName.trim()}` : "Bu";
}

/** Nama yang dilihat ibu: nama anaknya sendiri, bukan alias internal (BAL-001). */
export function childDisplayName(ctx: MotherBotContext): string {
  return ctx.childName?.trim() || ctx.childAlias;
}
