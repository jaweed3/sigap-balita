import { createSignal, Show, type JSX } from "solid-js";
import { IconChevron } from "../../../components/Icons";

/**
 * Seksi accordion halaman Evaluasi: satu baris ringkasan (ikon +
 * judul + kalimat keadaan) yang membuka isi panel lama saat diklik.
 * Tertutup secara default supaya halaman pendek dan bersih.
 */
export default function AccordionSection(props: {
  icon: JSX.Element;
  iconTone?: "amber";
  title: string;
  summary: string;
  children: JSX.Element;
}) {
  const [open, setOpen] = createSignal(false);
  return (
    <div class="panel eval-accordion">
      <button
        type="button"
        class="eval-accordion-head"
        aria-expanded={open()}
        onClick={() => setOpen(!open())}
      >
        <span
          class={`eval-accordion-icon${props.iconTone === "amber" ? " is-amber" : ""}`}
          aria-hidden="true"
        >
          {props.icon}
        </span>
        <span class="eval-accordion-texts">
          <strong>{props.title}</strong>
          <span class="small muted">{props.summary}</span>
        </span>
        <span
          class="eval-accordion-chev"
          style={{ transform: open() ? "rotate(90deg)" : "none" }}
          aria-hidden="true"
        >
          <IconChevron right />
        </span>
      </button>
      <Show when={open()}>
        <div class="eval-accordion-body">{props.children}</div>
      </Show>
    </div>
  );
}
