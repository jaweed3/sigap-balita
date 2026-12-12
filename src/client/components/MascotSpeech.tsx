import { Show, type JSX } from "solid-js";

export type MascotSpeechSize = "sm" | "md" | "lg";

/**
 * Unit generik "maskot + balon pesan" untuk popup loading, feedback, dan error.
 * Ukuran dari token (sm/md/lg) dan aspek gambar dibiarkan alami — tidak pernah
 * dipaksa persegi, supaya pose non-persegi tidak tampil penyok.
 * `plainBubble` untuk loading: teks polos tanpa kotak bingkai.
 */
export default function MascotSpeech(props: {
  src: string;
  alt?: string;
  message?: JSX.Element;
  size?: MascotSpeechSize;
  animate?: boolean;
  plainBubble?: boolean;
  /** Sembunyikan balon dari screen reader bila pesannya sudah ada di tempat lain. */
  ariaHiddenBubble?: boolean;
}) {
  return (
    <div class="mascot-speech">
      <Show when={props.message !== undefined}>
        <div
          class={`speech-bubble mascot-speech-bubble ${
            props.plainBubble ? "is-plain" : ""
          }`}
          aria-hidden={props.ariaHiddenBubble || undefined}
        >
          {props.message}
        </div>
      </Show>
      <img
        src={props.src}
        alt={props.alt ?? ""}
        class={`mascot-img mascot-speech-img mascot-speech-img-${
          props.size ?? "md"
        } ${props.animate ? "mascot-bob" : ""}`}
      />
    </div>
  );
}
