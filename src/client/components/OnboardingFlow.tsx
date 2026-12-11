import { createSignal, For, onCleanup, onMount, Show } from "solid-js";
import type { Role } from "../../shared/types";
import { playSlide } from "../lib/sfx";
// Pose mascot (public/assets) disalin ke src/assets agar bisa di-import Vite.
// Mascot onboarding adalah Wati, agen SigapBalita — ia memperkenalkan diri
// lalu membawakan kemampuannya satu per satu (bidan & kader).
import mascotHello from "../assets/mascot-hello.webp"; // melambai — salam Wati
import mascotCharming from "../assets/mascot-charming.webp"; // pegang tablet — memeriksa daftar
import mascotWonder from "../assets/mascot-wonder.webp"; // berpikir — memantau & mencari
import mascotExcited from "../assets/mascot-excited.webp"; // senang — selesai/berhasil
import mascotLetsgoo from "../assets/mascot-letsgoo.webp"; // berlari — siap berkunjung
import mascotCook from "../assets/mascot-cook.webp"; // juru masak — Jelaskan/MPASI pada SAJI

interface Step {
  tag: string;
  title: string;
  desc: string;
  img: string;
  cta?: string;
}

const BIDAN_STEPS: Step[] = [
  {
    tag: "Kenalan dulu · 1 dari 6",
    title: "Hai, aku Wati!",
    desc: "Hai, Bu Bidan! Aku Wati — agen di SigapBalita. Tiap bulan aku memindai register dan menyusun daftar kunjungan rumah, dan kamu yang memutuskan. Boleh kenalan sebentar? Aku ceritakan apa saja yang bisa kubantu.",
    img: mascotHello,
  },
  {
    tag: "Bisa bantu apa? · 2 dari 6",
    title: "1 · Menyusun antrean kunjunganmu",
    desc: "Di Perlu Kunjungan aku sudah menyusun siapa yang absen timbang, beratnya tidak naik, atau imunisasinya tertinggal. Kamu tinggal Setujui atau Tunda satu per satu — filter Menunggu menunjukkan antrean yang belum kamu putuskan. Profil lengkap tiap ibu ada di Data Ibu & Balita.",
    img: mascotCharming,
  },
  {
    tag: "Bisa bantu apa? · 3 dari 6",
    title: "2 · Menyiapkan konteks tiap anak",
    desc: "Sebelum kamu memutuskan, aku tulis alasannya dalam 1–2 kalimat di tiap baris, lengkap dengan skor prioritas dan usulan pembagian kader per RT. Klik nama anak untuk melihat detail dan brief kunjungan kadernya.",
    img: mascotCook,
  },
  {
    tag: "Bisa bantu apa? · 4 dari 6",
    title: "3 · Merangkum siklus untukmu",
    desc: "Di atas antrean ada ringkasanku: berapa anak terflag dibanding bulan lalu, tiga prioritas paling mendesak, dan RT mana yang cakupan timbangnya turun. Semua langkahku tercatat dan bisa Bidan periksa kembali kapan saja di Pindaian Agen.",
    img: mascotWonder,
  },
  {
    tag: "Bisa bantu apa? · 5 dari 6",
    title: "4 · Menyiapkan draf tindak lanjut",
    desc: "Setelah kader mencatat hasil kunjungan, aku siapkan draf WhatsApp untuk ibu sesuai kondisinya — jadwal imunisasi, rujukan, atau sekadar terima kasih. Kamu periksa di Evaluasi, ubah bila perlu, baru kirim. Aku tidak menyetujui antrean, mengirim pesan, memberi label gizi, atau memutuskan rujukan sendiri; penanda BGM selalu kamu verifikasi di hari buka.",
    img: mascotExcited,
  },
  {
    tag: "Penutup · 6 dari 6",
    title: "Yuk, kita mulai bersama-sama!",
    desc: "Aku Wati, siap membantumu tiap siklus — aku yang menyiapkan, kamu yang memutuskan. Demi masa depan balita Indonesia yang lebih baik, kita mulai dari satu kunjungan rumah hari ini. Selamat bekerja, Bu Bidan!",
    img: mascotLetsgoo,
    cta: "Mulai dari antrean",
  },
];

const KADER_STEPS: Step[] = [
  {
    tag: "Kenalan dulu · 1 dari 7",
    title: "Hai, aku Wati!",
    desc: "Hai, Kak Kader! Aku Wati, agen SigapBalita. Aku yang menyiapkan daftar kunjungan beserta alasannya untukmu — daftar itu sudah disetujui bidan sebelum sampai ke kamu. Yuk, aku tunjukkan cara kerjanya.",
    img: mascotHello,
  },
  {
    tag: "Halaman 2 dari 7",
    title: "Hari Ini: pilih rumah dari daftar",
    desc: "Di Hari Ini ada ringkasan tugasmu dan daftar per RT — hanya keluarga yang sudah disetujui bidan. Cari nama ibu/anak atau saring per RT dan status. Alasan tiap kunjungan sudah kutulis di kartunya.",
    img: mascotLetsgoo,
  },
  {
    tag: "Halaman 3 dari 7",
    title: "Baca brief sebelum berangkat",
    desc: "Buka satu tugas: kamu bisa lihat kenapa anak dikunjungi, riwayat berat & imunisasi terakhir, dan balasan WhatsApp ibu (sudah mau dikunjungi, datang ke posyandu, atau minta jadwal ulang).",
    img: mascotWonder,
  },
  {
    tag: "Halaman 4 dari 7",
    title: "Gunakan panduan SAJI",
    desc: "Salam, Ajak bicara kendala hadir, Jelaskan & bantu, lalu Ingatkan jadwal Posyandu dan Buku KIA. Centang tiap langkah di panel kunjungan.",
    img: mascotCook,
  },
  {
    tag: "Halaman 5 dari 7",
    title: "Catat hasil dalam 3 ketukan",
    desc: "Pilih hasil pertemuan dan simpan. Untuk tanda bahaya, menolak, pindah, dan anak sakit, catatannya wajib diisi untuk bidan. Jika ada tanda bahaya, laporan otomatis dieskalasikan ke bidan hari itu juga — kamu tidak menilai klinis.",
    img: mascotCharming,
  },
  {
    tag: "Halaman 6 dari 7",
    title: "Jadwal ulang & offline itu aman",
    desc: "Tugas berstatus Jadwal Ulang muncul lagi di Hari Ini untuk kamu kunjungi ulang. Kalau sinyal hilang, hasil kunjungan tersimpan di perangkat dan terkirim otomatis begitu online — tidak akan tercatat dobel. Di Wilayah Saya kamu bisa melihat balita di RT tugasmu, dan kirim pengingat WA template ke ibu dari panel tugas.",
    img: mascotExcited,
  },
  {
    tag: "Penutup · 7 dari 7",
    title: "Yuk, kita mulai bersama-sama!",
    desc: "Aku Wati, siap menemani tiap kunjunganmu — kamu yang bertemu keluarga, aku yang menyiapkan daftar dan brief-nya. Demi masa depan balita Indonesia yang lebih baik, ayo mulai dari rumah pertama hari ini. Semangat, Kak Kader!",
    img: mascotExcited,
    cta: "Mulai kunjungan",
  },
];

export default function OnboardingFlow(props: {
  role: Role;
  canClose?: boolean;
  onFinish: () => void;
}) {
  const [idx, setIdx] = createSignal(0);
  const steps = () => (props.role === "BIDAN" ? BIDAN_STEPS : KADER_STEPS);
  const current = () => steps()[idx()] ?? steps()[0];
  const isLast = () => idx() >= steps().length - 1;

  function done() {
    setIdx(0);
    props.onFinish();
  }

  function next() {
    if (isLast()) return done();
    setIdx((n) => n + 1);
    playSlide();
  }

  function prev() {
    if (idx() <= 0) return;
    setIdx((n) => n - 1);
    playSlide();
  }

  // Navigasi slide lewat keyboard: → lanjut (slide terakhir = selesai), ← kembali.
  onMount(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      )
        return;
      if (e.key === "ArrowRight") {
        e.preventDefault();
        next();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        prev();
      }
    };
    window.addEventListener("keydown", onKey);
    onCleanup(() => window.removeEventListener("keydown", onKey));
  });

  return (
    <main class="onboard-page">
      {/* Pure onboarding: tanpa logo/brand di pojok — header hanya tombol tutup bila dibuka dari sidebar */}
      <Show when={props.canClose}>
        <header
          class="onboard-topbar"
          style={{ "justify-content": "flex-end" }}
        >
          <button type="button" class="btn btn-outline btn-sm" onClick={done}>
            Tutup Panduan
          </button>
        </header>
      </Show>

      <section class="onboard-stage">
        <div class="onboard-art">
          <img src={current().img} alt={current().title} class="mascot-img" />
        </div>

        <div class="onboard-copy">
          <div class="onboard-tag">{current().tag}</div>
          <h1>{current().title}</h1>
          <p class="onboard-desc">{current().desc}</p>
        </div>
      </section>

      <footer class="onboard-footer">
        <div class="onboard-dots" aria-label="Progres onboarding">
          <For each={steps()}>
            {(_, i) => (
              <button
                type="button"
                class={`onboard-dot ${i() === idx() ? "active" : ""}`}
                aria-label={`Halaman ${i() + 1}`}
                onClick={() => {
                  setIdx(i());
                  playSlide();
                }}
              />
            )}
          </For>
        </div>

        <div style={{ display: "flex", gap: "10px" }}>
          <Show when={idx() > 0}>
            <button type="button" class="btn btn-outline" onClick={prev}>
              Kembali
            </button>
          </Show>
          <button type="button" class="btn" onClick={next}>
            {isLast() ? (current().cta ?? "Masuk ke Dashboard") : "Lanjut"}
          </button>
        </div>
      </footer>
    </main>
  );
}
