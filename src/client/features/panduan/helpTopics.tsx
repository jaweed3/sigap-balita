import { SKDN_SLIDES } from "@client/features/panduan/topics/SkdnTopic";
import { KEWENANGAN_SLIDES } from "@client/features/panduan/topics/KewenanganTopic";
import { SAJI_SLIDES } from "@client/features/panduan/topics/SajiTopic";
import { FUNDAMENTAL_SLIDES } from "@client/features/panduan/topics/FundamentalTopic";
import type { HelpSlide } from "@client/features/panduan/topics/shared";
import mascotWonder from "@client/assets/mascot-wonder.webp"; // berpikir — memantau angka SKDN
import mascotAnnoyed from "@client/assets/mascot-annoyed.webp"; // meneliti kesal — kewenangan memutuskan (pengganti mascot-review yang dibuang)
import mascotCook from "@client/assets/mascot-cook.webp"; // juru masak — Jelaskan/MPASI pada SAJI
import mascotAsking from "@client/assets/mascot-asking.webp"; // "?" — rumusan masalah

/**
 * Satu lane topik di Panduan: hub menampilkan lane-nya, lalu slide demi
 * slide di dalam lane itu saja — selesai/keluar kembali ke hub, lane lain
 * mulai selalu dari slide 1.
 */
export interface HelpTopic {
  id: string;
  title: string;
  desc: string;
  audience: string;
  img: string;
  imgAlt: string;
  slides: HelpSlide[];
}

export const HELP_TOPICS: HelpTopic[] = [
  {
    id: "skdn",
    title: "SKDN: S/K/D/N dan rasionya",
    desc: "Arti empat huruf SKDN, rasio D/S, D/K, dan N/D, lengkap dengan contoh hitung.",
    audience: "Bidan & Kader",
    img: mascotWonder,
    imgAlt: "Maskot SigapBalita berpikir memantau angka",
    slides: SKDN_SLIDES,
  },
  {
    id: "kewenangan-bidan",
    title: "Kewenangan Bidan: siapa memutuskan apa",
    desc: "Yang hanya bidan yang boleh memutuskan, yang dikerjakan kader, dan yang tidak pernah dilakukan agen.",
    audience: "Bidan & Kader",
    img: mascotAnnoyed,
    imgAlt: "Maskot SigapBalita memeriksa dengan teliti",
    slides: KEWENANGAN_SLIDES,
  },
  {
    id: "framework-saji",
    title: "Framework SAJI saat kunjungan rumah",
    desc: "Salam, Ajak bicara, Jelaskan & bantu, Ingatkan — maksud tiap langkah dan cara mencatat hasilnya.",
    audience: "Terutama Kader",
    img: mascotCook,
    imgAlt:
      "Maskot SigapBalita sebagai juru masak untuk langkah Jelaskan pada SAJI",
    slides: SAJI_SLIDES,
  },
  {
    id: "kenapa-proyek-ini-ada",
    title: "Kenapa proyek ini ada? Rumusan masalah",
    desc: "Fondasinya: data agregat tanpa daftar nama, kunjungan rumah yang manual, dan batas klaim yang jujur.",
    audience: "Bidan & Kader",
    img: mascotAsking,
    imgAlt: "Maskot SigapBalita bertanya-tanya soal masalahnya",
    slides: FUNDAMENTAL_SLIDES,
  },
];
