import { createEffect, onCleanup, Show } from "solid-js";
import mascotHeiyaa from "@client/assets/mascot-heiyaa.webp"; // semangat — aksi berhasil
import mascotSad from "@client/assets/mascot-sad.webp"; // sedih menangis — aksi gagal
import MascotSpeech from "@client/components/MascotSpeech";
import { playError, playSuccess } from "@client/lib/sfx";

export type FeedbackKind = "success" | "error";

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
 * mascot. Menutup sendiri setelah beberapa detik (berhasil lebih singkat,
 * gagal lebih lama agar sempat dibaca) — atau klik overlay / tombol ×.
 */
export default function FeedbackPopup(props: {
  feedback: Feedback | null;
  onClose: () => void;
  /** Override durasi auto-tutup per jenis (default: sukses 2,6 dtk, gagal 4,5 dtk). */
  durationMs?: Partial<Record<FeedbackKind, number>>;
}) {
  let timer: ReturnType<typeof setTimeout> | undefined;

  const durationFor = (kind: FeedbackKind) =>
    props.durationMs?.[kind] ?? (kind === "success" ? 2600 : 4500);

  createEffect(() => {
    const fb = props.feedback;
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
    if (fb) {
      // Efek suara mengikuti hasil yang diketahui popup ini — satu titik
      // untuk semua aksi, bukan ditembak per tombol.
      if (fb.kind === "success") playSuccess();
      else playError();
      timer = setTimeout(() => props.onClose(), durationFor(fb.kind));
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
          role={fb.kind === "error" ? "alert" : "status"}
          aria-label={fb.message}
          onClick={(e) => {
            if (e.target === e.currentTarget) props.onClose();
          }}
        >
          <div class="feedback-card">
            <button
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
            <div class="feedback-bar" aria-hidden="true">
              <span
                style={{ "animation-duration": `${durationFor(fb.kind)}ms` }}
              />
            </div>
          </div>
        </div>
      )}
    </Show>
  );
}
