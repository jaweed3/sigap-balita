import { Show } from "solid-js";
import mascotAsking from "@client/assets/mascot-asking.webp";
import "@client/features/landing/styles/landing.css";
import Modal from "@client/components/Modal";

/**
 * Overlay modal untuk menginformasikan status Early Access sebelum
 * pengunjung masuk ke halaman demo/login aplikasi.
 */
export default function EarlyAccessModal(props: {
  open: boolean;
  onContinue: () => void;
  onClose: () => void;
  /** Jalan ke login asli, diberi label apa adanya (bukan disamarkan demo). */
  onLogin?: () => void;
}) {
  return (
    <Show when={props.open}>
      <Modal
        backdropClass="ea-backdrop"
        cardClass="ea-modal"
        labelledBy="eaModalTitle"
        onClose={props.onClose}
      >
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
          SigapBalita saat ini masih dalam pengembangan aktif. Lanjut ke Demo
          membuka akun contoh dengan data simulasi, tanpa kata sandi dan
          terpisah dari data asli.
        </p>
        <div class="ea-actions">
          <button type="button" class="lp-btn-pill" onClick={props.onContinue}>
            Lanjut ke Demo
          </button>
          <Show when={props.onLogin}>
            <button
              type="button"
              class="lp-btn-pill lp-btn-pill--light"
              onClick={() => props.onLogin?.()}
            >
              Masuk akun asli
            </button>
          </Show>
          <button
            type="button"
            class="lp-btn-pill lp-btn-pill--light"
            onClick={props.onClose}
          >
            Tutup
          </button>
        </div>
      </Modal>
    </Show>
  );
}
