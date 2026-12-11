import { Show } from "solid-js";
import mascotSad from "../assets/mascot-sad.webp"; // sedih menangis — error umum / gagal memuat
import mascotAngry from "../assets/mascot-angry.webp"; // kesal — aksi ditolak server
import mascotAsking from "../assets/mascot-asking.webp"; // "?" — halaman tidak ditemukan

const MASCOTS = {
  sad: {
    src: mascotSad,
    alt: "Maskot Melati sedih",
    bubble: "Aduh… ada yang error nih.",
  },
  angry: {
    src: mascotAngry,
    alt: "Maskot Melati kesal",
    bubble: "Huff, gagal nih!",
  },
  asking: {
    src: mascotAsking,
    alt: "Maskot Melati kebingungan",
    bubble: "Loh, halamannya ke mana?",
  },
} as const;

export type ErrorPageMascot = keyof typeof MASCOTS;

/**
 * Halaman error penuh dengan mascot yang sesuai kesalahannya.
 * Dipakai sebagai fallback ErrorBoundary (crash render) dan untuk
 * kegagalan memuat awal (belum ada data sama sekali). Dengan
 * `embedded`, tampil sebagai isi halaman di dalam shell aplikasi.
 */
export default function ErrorPage(props: {
  title?: string;
  message?: string;
  /** Pesan teknis asli, ditampilkan kecil di balik "Detail teknis". */
  detail?: string;
  mascot?: ErrorPageMascot;
  onRetry?: () => void;
  retryLabel?: string;
  embedded?: boolean;
}) {
  const mascot = () => MASCOTS[props.mascot ?? "sad"];
  const retry = () =>
    props.onRetry ? props.onRetry() : window.location.reload();

  return (
    <main class={`error-page ${props.embedded ? "embedded" : ""}`}>
      <div class="error-card">
        <div class="error-mascot-wrap">
          <div class="speech-bubble error-bubble" aria-hidden="true">
            {mascot().bubble}
          </div>
          <img
            src={mascot().src}
            alt={mascot().alt}
            class="mascot-img error-mascot"
            width="168"
            height="168"
          />
        </div>

        <h1>{props.title ?? "Yah, ada yang tidak beres"}</h1>
        <p class="error-message">
          {props.message ??
            "Maaf ya, datanya belum bisa dimuat. Coba periksa koneksi lalu tekan Coba Lagi — data yang sudah tersimpan tidak akan hilang."}
        </p>

        <div class="error-actions">
          <button type="button" class="btn" onClick={retry}>
            {props.retryLabel ?? "Coba Lagi"}
          </button>
          <Show when={props.onRetry}>
            <button
              type="button"
              class="btn btn-outline"
              onClick={() => window.location.reload()}
            >
              Muat Ulang Halaman
            </button>
          </Show>
        </div>

        <Show when={props.detail}>
          <details class="error-detail">
            <summary>Detail teknis</summary>
            <p>{props.detail}</p>
          </details>
        </Show>
      </div>
    </main>
  );
}
