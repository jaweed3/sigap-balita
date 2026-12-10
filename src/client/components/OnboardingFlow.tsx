import { createSignal, For, Show } from "solid-js";
import type { Role } from "../../shared/types";
// Pose mascot (public/assets) disalin ke src/assets agar bisa di-import Vite.
import mascotHello from "../assets/mascot-hello.png";      // melambai — salam S()
import mascotCharming from "../assets/mascot-charming.png"; // pegang tablet — memeriksa daftar
import mascotWonder from "../assets/mascot-wonder.png";     // berpikir — memantau & mencari
import mascotExcited from "../assets/mascot-excited.png";   // senang — selesai/berhasil
import mascotLetsgoo from "../assets/mascot-letsgoo.png";   // berlari — siap berkunjung

interface Step {
  tag: string;
  title: string;
  desc: string;
  img: string;
  preview: { label: string; tone: "emerald" | "amber" | "neutral" }[];
}

const BIDAN_STEPS: Step[] = [
  {
    tag: "Halaman 1 dari 3",
    title: "Cek siapa yang terlewat",
    desc: "Buka Perlu Kunjungan untuk melihat ibu dan balita yang absen timbang, BB tidak naik, atau imunisasi tertinggal. Setujui atau tunda kunjungan satu per satu per anak — gunakan filter Menunggu untuk melihat siapa saja yang belum disetujui.",
    img: mascotCharming,
    preview: [
      { label: "Ibu Lestari · Absen 2 bln", tone: "amber" },
      { label: "Setujui", tone: "emerald" },
      { label: "Tunda", tone: "neutral" },
    ],
  },
  {
    tag: "Halaman 2 dari 3",
    title: "Pantau profil tiap ibu",
    desc: "Buka Data Ibu & Balita di sidebar untuk mengecek riwayat berat badan, buku KIA, dan status imunisasi kapan saja.",
    img: mascotWonder,
    preview: [
      { label: "48 Balita Terdaftar", tone: "emerald" },
      { label: "Riwayat BB", tone: "neutral" },
      { label: "Imunisasi", tone: "neutral" },
    ],
  },
  {
    tag: "Halaman 3 dari 3",
    title: "Kirim tugas & putuskan rujukan",
    desc: "Kader hanya menerima daftar yang sudah Anda setujui — tidak ada yang terkirim sebelum Anda menyetujui. Setelah dikirim, kader menerima tugas dan ibu menerima WhatsApp dari nomor posyandu (Baileys), dan ibu dapat membalas via WhatsApp bila perlu. Penanda BGM dan tanda bahaya selalu menunggu keputusan Anda.",
    img: mascotExcited,
    preview: [
      { label: "Kirim ke Kader", tone: "emerald" },
      { label: "Rujukan BGM", tone: "amber" },
    ],
  },
];

const KADER_STEPS: Step[] = [
  {
    tag: "Halaman 1 dari 3",
    title: "Pilih rumah dari daftar",
    desc: "Daftar di menu Perlu Dikunjungi hanya berisi keluarga yang sudah disetujui bidan untuk dikunjungi.",
    img: mascotLetsgoo,
    preview: [
      { label: "Ibu Dewi · RT 01/RW 05", tone: "amber" },
      { label: "Mulai Kunjungan", tone: "emerald" },
    ],
  },
  {
    tag: "Halaman 2 dari 3",
    title: "Gunakan panduan SAJI",
    desc: "Salam, Ajak bicara kendala hadir, Jelaskan & bantu, lalu Ingatkan jadwal Posyandu dan Buku KIA.",
    img: mascotHello,
    preview: [
      { label: "Salam", tone: "neutral" },
      { label: "Ajak bicara", tone: "neutral" },
      { label: "Jelaskan", tone: "neutral" },
      { label: "Ingatkan KIA", tone: "emerald" },
    ],
  },
  {
    tag: "Halaman 3 dari 3",
    title: "Catat hasil dalam 3 ketukan",
    desc: "Pilih hasil pertemuan dan simpan. Jika ada tanda bahaya, laporan otomatis dieskalasikan ke bidan.",
    img: mascotExcited,
    preview: [
      { label: "Akan ke Posyandu", tone: "emerald" },
      { label: "Tanda Bahaya → Bidan", tone: "amber" },
    ],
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

  return (
    <main class="onboard-page">
      {/* Pure onboarding: tanpa logo/brand di pojok — header hanya tombol tutup bila dibuka dari sidebar */}
      <Show when={props.canClose}>
        <header class="onboard-topbar" style={{ "justify-content": "flex-end" }}>
          <button type="button" class="btn btn-outline btn-sm" onClick={done}>
            Tutup Panduan
          </button>
        </header>
      </Show>

      <section class="onboard-stage">
        <div class="onboard-art">
          <img src={current().img} alt={current().title} class="mascot-img" width="220" height="220" />
        </div>

        <div class="onboard-copy">
          <div class="onboard-tag">{current().tag}</div>
          <h1>{current().title}</h1>
          <p class="onboard-desc">{current().desc}</p>

          <div class="onboard-preview">
            <For each={current().preview}>
              {(p) => <span class={`onboard-pill ${p.tone}`}>{p.label}</span>}
            </For>
          </div>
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
                onClick={() => setIdx(i())}
              />
            )}
          </For>
        </div>

        <div style={{ display: "flex", gap: "10px" }}>
          <Show when={idx() > 0}>
            <button type="button" class="btn btn-outline" onClick={() => setIdx((n) => n - 1)}>
              Kembali
            </button>
          </Show>
          <button
            type="button"
            class="btn"
            onClick={() => (isLast() ? done() : setIdx((n) => n + 1))}
          >
            {isLast() ? "Masuk ke Dashboard" : "Lanjut"}
          </button>
        </div>
      </footer>
    </main>
  );
}
