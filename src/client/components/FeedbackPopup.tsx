import { createEffect, onCleanup, Show } from "solid-js";
import mascotHeiyaa from "@client/assets/mascot-heiyaa.webp"; // semangat — aksi berhasil
import mascotSad from "@client/assets/mascot-sad.webp"; // sedih menangis — aksi gagal
import MascotSpeech from "@client/components/MascotSpeech";
import { playError, playSuccess } from "@client/lib/sfx";
import { feedbackAutoCloseMs, type FeedbackKind } from "@client/lib/feedback";
import { focusableWithin, nextTrapIndex } from "@client/lib/modalFocus";

export type { FeedbackKind };

export interface Feedback {
  kind: FeedbackKind;
  message: string;
  /** Berubah tiap popup baru — memicu animasi & timer dari awal. */
  key: number;
}

const MASCOTS: Record<FeedbackKind, { src: string; alt: string; sub: string }> =
  {
    success: {
      src: mascotHeiyaa,
      alt: "",
      sub: "Mantap! Perubahan sudah tersimpan.",
    },
    error: {
      src: mascotSad,
      alt: "",
      sub: "Tidak berhasil diproses. Coba lagi ya.",
    },
  };

/**
 * Popup feedback tengah layar di atas overlay semi-transparan, dengan
 * mascot. Sukses menutup sendiri; ERROR tidak auto-tutup (UNIDA-503) —
 * pengguna membaca lalu menutup lewat tombol Tutup/×/Escape/klik overlay,
 * dan fokus kembali ke elemen sebelum popup.
 */
export default function FeedbackPopup(props: {
  feedback: Feedback | null;
  onClose: () => void;
  /** Override durasi auto-tutup; null = tidak auto-tutup. */
  durationMs?: Partial<Record<FeedbackKind, number | null>>;
}) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let closeBtn: HTMLButtonElement | undefined;
  let previouslyFocused: HTMLElement | null = null;
  let stoleFocus = false;

  const durationFor = (kind: FeedbackKind) =>
    feedbackAutoCloseMs(kind, props.durationMs);

  createEffect(() => {
    const fb = props.feedback;
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
    if (!fb) {
      if (stoleFocus && previouslyFocused?.isConnected) {
        previouslyFocused.focus({ preventScroll: true });
      }
      stoleFocus = false;
      previouslyFocused = null;
      return;
    }
    // Efek suara mengikuti hasil yang diketahui popup ini — satu titik
    // untuk semua aksi, bukan ditembak per tombol.
    if (fb.kind === "success") playSuccess();
    else playError();
    const ms = durationFor(fb.kind);
    if (ms !== null) timer = setTimeout(() => props.onClose(), ms);
    if (fb.kind === "error") {
      previouslyFocused =
        document.activeElement instanceof HTMLElement &&
        document.activeElement !== document.body
          ? document.activeElement
          : null;
      stoleFocus = true;
      // Tunggu DOM popup terpasang, lalu fokus ke tombol tutup agar
      // pembaca layar & keyboard langsung sampai ke aksi menutup.
      requestAnimationFrame(() => closeBtn?.focus({ preventScroll: true }));
      const onKey = (e: KeyboardEvent) => {
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          props.onClose();
        } else if (e.key === "Tab") {
          e.preventDefault();
          const overlay = closeBtn?.closest<HTMLElement>(".feedback-overlay");
          const items = overlay ? focusableWithin(overlay) : [];
          const current = items.indexOf(document.activeElement as HTMLElement);
          items[nextTrapIndex(current, items.length, e.shiftKey)]?.focus({
            preventScroll: true,
          });
        }
      };
      document.addEventListener("keydown", onKey, true);
      onCleanup(() => document.removeEventListener("keydown", onKey, true));
    }
  });

  onCleanup(() => {
    if (timer !== undefined) clearTimeout(timer);
  });

  return (
    <Show when={props.feedback} keyed>
      {(fb) => (
        <div
          class="feedback-overlay"
          data-modal-exempt
          role={fb.kind === "error" ? "alertdialog" : "status"}
          aria-label={fb.message}
          onClick={(e) => {
            if (e.target === e.currentTarget) props.onClose();
          }}
        >
          <div class="feedback-card">
            <button
              ref={closeBtn}
              type="button"
              class="feedback-close"
              aria-label="Tutup"
              onClick={() => props.onClose()}
            >
              ×
            </button>
            <MascotSpeech
              src={MASCOTS[fb.kind].src}
              alt={MASCOTS[fb.kind].alt}
              message={fb.message}
              size="md"
            />
            <p class="feedback-sub">{MASCOTS[fb.kind].sub}</p>
            <Show
              when={durationFor(fb.kind) !== null}
              fallback={
                <button
                  type="button"
                  class="btn btn-sm feedback-dismiss"
                  onClick={() => props.onClose()}
                >
                  Tutup
                </button>
              }
            >
              <div class="feedback-bar" aria-hidden="true">
                <span
                  style={{
                    "animation-duration": `${durationFor(fb.kind)}ms`,
                  }}
                />
              </div>
            </Show>
          </div>
        </div>
      )}
    </Show>
  );
}
