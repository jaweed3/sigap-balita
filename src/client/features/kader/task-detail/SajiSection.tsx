import { For } from "solid-js";
import mascotCook from "@client/assets/mascot-cook.webp"; // juru masak — Jelaskan/MPASI pada SAJI
import { SAJI_ITEMS } from "@client/features/kader/task-detail/kaderTaskShared";

export default function SajiSection(props: {
  sajiDone: Record<string, boolean>;
  onToggleSaji: (key: string) => void;
}) {
  return (
    <section class="kader-detail-section">
      <h3>
        <img
          src={mascotCook}
          alt=""
          class="saji-mascot"
          width="28"
          height="28"
          style={{ "vertical-align": "middle" }}
        />{" "}
        Panduan SAJI
      </h3>
      <div class="saji-strip kader-saji-checks">
        <For each={SAJI_ITEMS}>
          {(item) => (
            <button
              type="button"
              class={`saji-tag saji-check ${props.sajiDone[item.key] ? "done" : ""}`}
              aria-pressed={!!props.sajiDone[item.key]}
              onClick={() => props.onToggleSaji(item.key)}
            >
              <b>{item.letter}</b> {item.label}{" "}
              {props.sajiDone[item.key] ? "✓" : ""}
            </button>
          )}
        </For>
      </div>
      <div class="small muted">
        Centang tiap langkah saat kunjungan — daftar centang hanya di panel ini,
        hasil resmi tetap dicatat lewat formulir hasil.
      </div>
    </section>
  );
}
