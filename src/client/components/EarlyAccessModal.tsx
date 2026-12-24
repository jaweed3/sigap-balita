import { createEffect, onCleanup, Show } from "solid-js";
import mascotAsking from "@client/assets/mascot-asking.webp";
import "@client/features/landing/styles/landing.css";

/**
 * Overlay modal untuk menginformasikan status Early Access sebelum
 * pengunjung masuk ke halaman demo/login aplikasi.
 */
export default function EarlyAccessModal(props: {
  open: boolean;
  onContinue: () => void;
  onClose: () => void;
}) {
  createEffect(() => {
    if (!props.open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") props.onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    onCleanup(() => window.removeEventListener("keydown", onKeyDown));
  });

  return (
    <Show when={props.open}>
      <div
        class="ea-backdrop"
        role="dialog"
        aria-modal="true"
        aria-labelledby="eaModalTitle"
        onClick={(e) => {
          if (e.target === e.currentTarget) props.onClose();
        }}
      >
        <div class="ea-modal">
          <span class="ea-badge">Early Access · Dalam Pengembangan</span>
          <img
            src={mascotAsking}
            alt="Maskot Melati SigapBalita"
            class="ea-mascot"
            width="124"
            height="141"
          />
          <h3 class="ea-title" id="eaModalTitle">
            Sistem Masih Tahap Early Access
          </h3>
          <p class="ea-desc">
            SigapBalita saat ini masih dalam pengembangan aktif. Data dan alur
            yang tampil merupakan simulasi Posyandu untuk uji coba.
          </p>
          <div class="ea-actions">
            <button
              type="button"
              class="lp-btn-pill"
              onClick={props.onContinue}
            >
              Lanjut ke Demo
            </button>
            <button
              type="button"
              class="lp-btn-pill lp-btn-pill--light"
              onClick={props.onClose}
            >
              Tutup
            </button>
          </div>
        </div>
      </div>
    </Show>
  );
}
