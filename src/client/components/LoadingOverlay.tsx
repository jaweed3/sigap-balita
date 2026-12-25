import { createEffect, createSignal, onCleanup, Show } from "solid-js";
import mascotTired from "@client/assets/mascot-tired.webp"; // lelah menunggu — "tunggu sebentar ya…"
import MascotSpeech from "@client/components/MascotSpeech";

/** Kalimat bujukan yang berganti selama memuat (dipakai bila message tidak diberikan). */
const DEFAULT_PHRASES = [
  "Tunggu sebentar ya…",
  "Lagi diambilkan datanya…",
  "Hampir selesai, sabar ya…",
];

/**
 * Popup loading hampir transparan: mascot lelah-menunggu dengan speech
 * bubble "tunggu sebentar ya…". Backdrop & kartu tembus pandang supaya
 * konteks halaman di belakangnya tetap terlihat samar.
 *
 * `delayMs` menahan popup sebentar sebelum muncul agar operasi yang
 * selesai cepat tidak membuat layar berkedip.
 */
export default function LoadingOverlay(props: {
  show: boolean;
  message?: string;
  delayMs?: number;
  /** Pose maskot khusus pemakaian ini (bawaan: mascot-tired "lelah menunggu"). */
  mascot?: string;
}) {
  const [visible, setVisible] = createSignal(false);
  const [phraseIdx, setPhraseIdx] = createSignal(0);
  let showTimer: ReturnType<typeof setTimeout> | undefined;
  let phraseTimer: ReturnType<typeof setInterval> | undefined;

  function clearTimers() {
    if (showTimer !== undefined) clearTimeout(showTimer);
    if (phraseTimer !== undefined) clearInterval(phraseTimer);
    showTimer = undefined;
    phraseTimer = undefined;
  }

  createEffect(() => {
    clearTimers();
    if (props.show) {
      setPhraseIdx(0);
      showTimer = setTimeout(() => setVisible(true), props.delayMs ?? 250);
      phraseTimer = setInterval(
        () => setPhraseIdx((i) => (i + 1) % DEFAULT_PHRASES.length),
        2800,
      );
    } else {
      setVisible(false);
    }
  });

  onCleanup(clearTimers);

  // Titik animasi ditambahkan sendiri — buang "…"/"." di ujung kalimat.
  const bubbleText = () =>
    (props.message ?? DEFAULT_PHRASES[phraseIdx()]).replace(/[…\.]+$/, "");

  return (
    <Show when={visible()}>
      <div
        class="loading-overlay"
        role="status"
        aria-busy="true"
        aria-label="Sedang memuat. Tunggu sebentar ya."
      >
        <div class="loading-card">
          {/* Bubble disembunyikan dari screen reader: label status di atas sudah cukup. */}
          <MascotSpeech
            src={props.mascot ?? mascotTired}
            size="lg"
            animate
            plainBubble
            ariaHiddenBubble
            message={
              <>
                <span>{bubbleText()}</span>
                <span class="loading-dots">
                  <i>.</i>
                  <i>.</i>
                  <i>.</i>
                </span>
              </>
            }
          />
          <div class="loading-bar" aria-hidden="true">
            <span />
          </div>
        </div>
      </div>
    </Show>
  );
}
