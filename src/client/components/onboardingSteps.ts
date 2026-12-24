// Pose mascot (public/assets) disalin ke src/assets agar bisa di-import Vite.
// Mascot onboarding adalah Melati, agen SigapBalita — ia memperkenalkan diri
// lalu membawakan kemampuannya satu per satu (bidan & kader).
// Naskah rekaman voice-over per step: docs/onboarding-voice-script.md
// (desc di bawah harus selalu sama dengan teks rekaman di dokumen itu).
import mascotHello from "@client/assets/mascot-hello.webp"; // melambai — salam Melati
import mascotCharming from "@client/assets/mascot-charming.webp"; // pegang tablet — memeriksa daftar
import mascotWonder from "@client/assets/mascot-wonder.webp"; // berpikir — memantau & mencari
import mascotExcited from "@client/assets/mascot-excited.webp"; // senang — selesai/berhasil
import mascotLetsgoo from "@client/assets/mascot-letsgoo.webp"; // berlari — siap berkunjung
import mascotCook from "@client/assets/mascot-cook.webp"; // juru masak — Jelaskan/MPASI pada SAJI

export interface Step {
  tag: string;
  title: string;
  desc: string;
  audio: string;
  img: string;
  cta?: string;
}

export const BIDAN_STEPS: Step[] = [
  {
    tag: "Kenalan dulu · 1 dari 6",
    title: "Hai, aku Melati!",
    desc: "Hai, Bu Bidan! Aku Melati, agen SigapBalita. Setiap bulan aku memindai register, lalu menyusun daftar kunjungan rumah untukmu. Kamu yang memutuskan. Sebentar ya, aku ceritakan tugasku.",
    img: mascotHello,
    audio: "/audio/onboarding/bidan-1.mp3",
  },
  {
    tag: "Bisa bantu apa? · 2 dari 6",
    title: "1 · Menyusun antrean kunjunganmu",
    desc: "Di Perlu Kunjungan, aku sudah susun siapa yang absen timbang, beratnya tidak naik, atau vaksinnya tertinggal. Kamu tinggal Setujui atau Tunda, satu per satu. Detail tiap anak ada di Data Ibu & Balita.",
    img: mascotCharming,
    audio: "/audio/onboarding/bidan-2.mp3",
  },
  {
    tag: "Bisa bantu apa? · 3 dari 6",
    title: "2 · Menyiapkan konteks tiap anak",
    desc: "Tiap baris kuberi alasan singkat dan skor prioritas. Ada juga usul pembagian kader per RT. Klik nama anak untuk melihat detail dan brief kadernya.",
    img: mascotCook,
    audio: "/audio/onboarding/bidan-3.mp3",
  },
  {
    tag: "Bisa bantu apa? · 4 dari 6",
    title: "3 · Merangkum siklus untukmu",
    desc: "Di atas antrean ada ringkasanku: anak terflag bulan ini dibanding bulan lalu, tiga yang paling mendesak, dan RT yang cakupan timbangnya turun. Semua langkahku tercatat di Pindaian Agen.",
    img: mascotWonder,
    audio: "/audio/onboarding/bidan-4.mp3",
  },
  {
    tag: "Bisa bantu apa? · 5 dari 6",
    title: "4 · Menyiapkan draf tindak lanjut",
    desc: "Setelah kader mencatat hasil, aku siapkan draf WhatsApp untuk ibu. Bidan periksa dulu di Evaluasi, ubah bila perlu, baru kirim. Ingat ya: aku tidak menyetujui, tidak mengirim, dan tidak memutuskan rujukan. Penanda BGM selalu Bidan verifikasi di hari buka.",
    img: mascotExcited,
    audio: "/audio/onboarding/bidan-5.mp3",
  },
  {
    tag: "Penutup · 6 dari 6",
    title: "Yuk, kita mulai bersama-sama!",
    desc: "Aku Melati, siap membantumu tiap siklus. Aku menyiapkan, kamu yang memutuskan. Kita mulai dari satu kunjungan rumah hari ini. Selamat bekerja, Bu Bidan!",
    img: mascotLetsgoo,
    audio: "/audio/onboarding/bidan-6.mp3",
    cta: "Mulai dari antrean",
  },
];

export const KADER_STEPS: Step[] = [
  {
    tag: "Kenalan dulu · 1 dari 7",
    title: "Hai, aku Melati!",
    desc: "Hai, Kak Kader! Aku Melati, agen SigapBalita. Akulah yang menyiapkan daftar kunjungan beserta alasannya. Daftar itu sudah disetujui bidan. Yuk, kukenalkan cara kerjanya.",
    img: mascotHello,
    audio: "/audio/onboarding/kader-1.mp3",
  },
  {
    tag: "Halaman 2 dari 7",
    title: "Hari Ini: pilih rumah dari daftar",
    desc: "Di Hari Ini ada tugasmu, dikelompokkan per RT. Hanya keluarga yang sudah disetujui bidan. Cari nama ibu atau anak, atau saring per RT dan status. Alasan tiap kunjungan sudah ada di kartunya.",
    img: mascotLetsgoo,
    audio: "/audio/onboarding/kader-2.mp3",
  },
  {
    tag: "Halaman 3 dari 7",
    title: "Baca brief sebelum berangkat",
    desc: "Buka satu tugas untuk melihat alasannya. Di sana ada riwayat berat dan vaksin terakhir. Ada juga balasan WhatsApp ibu: mau dikunjungi, datang ke posyandu, atau minta jadwal ulang.",
    img: mascotWonder,
    audio: "/audio/onboarding/kader-3.mp3",
  },
  {
    tag: "Halaman 4 dari 7",
    title: "Gunakan panduan SAJI",
    desc: "Ikuti panduan SAJI: Salam, Ajak bicara, Jelaskan, lalu Ingatkan jadwal posyandu dan Buku KIA. Centang tiap langkah di panel kunjungan.",
    img: mascotCook,
    audio: "/audio/onboarding/kader-4.mp3",
  },
  {
    tag: "Halaman 5 dari 7",
    title: "Catat hasil dalam 3 ketukan",
    desc: "Pilih hasil pertemuanmu, lalu simpan. Untuk tanda bahaya, menolak, pindah, dan anak sakit, catatan wajib diisi. Ada tanda bahaya? Laporanmu langsung diteruskan ke bidan hari itu juga. Kamu tidak menilai klinis.",
    img: mascotCharming,
    audio: "/audio/onboarding/kader-5.mp3",
  },
  {
    tag: "Halaman 6 dari 7",
    title: "Jadwal ulang & offline itu aman",
    desc: "Tugas berstatus Jadwal Ulang muncul lagi di Hari Ini. Kalau sinyal hilang, hasilmu tersimpan di HP dan terkirim otomatis saat online. Tidak akan tercatat dobel. Di Wilayah Saya, kamu bisa melihat balita di RT tugasmu.",
    img: mascotExcited,
    audio: "/audio/onboarding/kader-6.mp3",
  },
  {
    tag: "Penutup · 7 dari 7",
    title: "Yuk, kita mulai bersama-sama!",
    desc: "Aku Melati, siap menemani tiap kunjunganmu. Kamu bertemu keluarga, aku menyiapkan daftar dan brief-nya. Ayo mulai dari rumah pertama hari ini. Semangat, Kak Kader!",
    img: mascotExcited,
    audio: "/audio/onboarding/kader-7.mp3",
    cta: "Mulai kunjungan",
  },
];
