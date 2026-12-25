/** Data statis landing: langkah scrollytelling & siklus maskot hero. */

import mascotHello from "@client/assets/mascot-hello.webp";
import mascotExcited from "@client/assets/mascot-excited.webp";
import mascotCalm from "@client/assets/mascot-calm.webp";
import mascotAsking from "@client/assets/mascot-asking.webp";
import mascotLetsgoo from "@client/assets/mascot-letsgoo.webp";
import mascotCharming from "@client/assets/mascot-charming.webp";
import mascotWonder from "@client/assets/mascot-wonder.webp";
import mascotHaha from "@client/assets/mascot-haha.webp";
import mascotBlushing from "@client/assets/mascot-blushing.webp";

export interface ScrollyStepData {
  numLabel: string;
  shortTitle: string;
  shortDesc: string;
  stageTitle: string;
  stageDesc: string;
  caption: string;
  img: string;
  bg: string;
}

export const SCROLLY_STEPS: ScrollyStepData[] = [
  {
    numLabel: "Langkah 01 · Bidan",
    shortTitle: "Impor & Sapa Data",
    shortDesc:
      "Bidan mengimpor catatan penimbangan bulanan Posyandu tanpa perlu input ulang manual.",
    stageTitle: "1. Impor & Sapa Data",
    stageDesc:
      "Catatan timbang balita dari register Posyandu langsung dirapikan agar siap dipindai.",
    caption: "42 balita terbaca dari Posyandu Melati 04",
    img: mascotHello,
    bg: "linear-gradient(180deg, #F5F7F1 0%, #E3ECD8 100%)",
  },
  {
    numLabel: "Langkah 02 · Co-Pilot",
    shortTitle: "Pindai Anomali Layanan",
    shortDesc:
      "Setiap tanda—absen timbang, berat tidak naik, atau imunisasi tertinggal—selalu disertai alasannya.",
    stageTitle: "2. Pindai Anomali Layanan",
    stageDesc:
      "Agen menandai balita yang terlewat layanannya beserta bukti dari catatan penimbangan.",
    caption: "9 anak bertanda prioritas dengan alasan jelas",
    img: mascotAsking,
    bg: "linear-gradient(180deg, #F7F5EE 0%, #EAE7D3 100%)",
  },
  {
    numLabel: "Langkah 03 · Human-in-the-Loop",
    shortTitle: "Gerbang Persetujuan Bidan",
    shortDesc:
      "Agen hanya mengusulkan. Keputusan klinis dan prioritas kunjungan tetap di tangan bidan.",
    stageTitle: "3. Gerbang Persetujuan Bidan",
    stageDesc:
      "Bidan meninjau antrean usulan, menyetujui kunjungan, menunda, atau menentukan kandidat rujukan.",
    caption: "7 kunjungan disetujui · 2 ditunda untuk observasi",
    img: mascotCalm,
    bg: "linear-gradient(180deg, #F2F6F4 0%, #DCE8E0 100%)",
  },
  {
    numLabel: "Langkah 04 · Kader Lapangan",
    shortTitle: "Kader Turun ke RT",
    shortDesc:
      "Antarmuka kader ringkas untuk lapangan: buka brief keluarga, tandai panduan SAJI, dan kirim hasil.",
    stageTitle: "4. Kader Turun ke RT",
    stageDesc:
      "Kader menerima daftar tugas per RT lengkap dengan checklist SAJI dan mencatat hasil dalam tiga ketukan.",
    caption: "3 RT aktif · Checklist SAJI siap dipakai",
    img: mascotLetsgoo,
    bg: "linear-gradient(180deg, #F3F8EE 0%, #D9E9CB 100%)",
  },
  {
    numLabel: "Langkah 05 · Penutupan Siklus",
    shortTitle: "Evaluasi & Siklus Tertutup",
    shortDesc:
      "Semua catatan kembali ke register bidan, menutup loop sebelum jadwal Posyandu bulan berikutnya.",
    stageTitle: "5. Evaluasi & Siklus Tertutup",
    stageDesc:
      "Bidan mengevaluasi hasil kunjungan, mengekspor laporan, dan menyiapkan pesan tindak lanjut ke orang tua.",
    caption: "Siklus bulan ini selesai · 100% loop tertutup",
    img: mascotCharming,
    bg: "linear-gradient(180deg, #F8F5F0 0%, #E7EBD8 100%)",
  },
];

export const HERO_MASCOT_CYCLE = [
  mascotHello,
  mascotExcited,
  mascotCalm,
  mascotLetsgoo,
  mascotHaha,
  mascotCharming,
  mascotBlushing,
  mascotWonder,
];
