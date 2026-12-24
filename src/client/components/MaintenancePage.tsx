import { Show } from "solid-js";
import mascotTired from "@client/assets/mascot-tired.webp";
import "@client/features/landing/styles/landing.css";

/**
 * Halaman penuh saat mode perbaikan sistem (maintenance) aktif.
 * Mengikuti pola ErrorPage.tsx agar konsisten dengan shell aplikasi.
 */
export default function MaintenancePage(props: {
  onBackHome?: () => void;
  contactEmail?: string;
}) {
  const email = () => props.contactEmail ?? "wedjaw22@gmail.com";

  return (
    <main class="maint-page" aria-live="polite">
      <div class="maint-card">
        <div class="maint-bubble">Sebentar ya, lagi dirapikan!</div>
        <img
          src={mascotTired}
          alt="Maskot Melati SigapBalita sedang istirahat"
          class="maint-mascot"
          width="150"
          height="209"
        />
        <h1 class="maint-title">Sistem Sedang Dalam Perbaikan</h1>
        <p class="maint-desc">
          Kami sedang melakukan pembaruan agar layanan SigapBalita lebih stabil
          untuk bidan dan kader. Silakan coba beberapa saat lagi.
        </p>
        <div class="maint-actions">
          <button
            type="button"
            class="lp-btn-pill"
            onClick={() => window.location.reload()}
          >
            Muat Ulang
          </button>
          <Show when={props.onBackHome}>
            <button
              type="button"
              class="lp-btn-pill lp-btn-pill--light"
              onClick={props.onBackHome}
            >
              Kembali ke Beranda
            </button>
          </Show>
        </div>
        <p class="maint-contact">
          Butuh bantuan? Hubungi <a href={`mailto:${email()}`}>{email()}</a>
        </p>
      </div>
    </main>
  );
}
