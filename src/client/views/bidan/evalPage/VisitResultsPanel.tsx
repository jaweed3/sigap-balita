import { For, Show } from "solid-js";
import mascotTired from "../../../assets/mascot-tired.webp"; // lelah menunggu — belum ada laporan kader
import { IconUsers } from "../../../components/Icons";
import {
  outcomeLabel,
  taskStatusLabel,
  taskStatusTone,
} from "../../../lib/format";

/**
 * Hero Hasil Kunjungan gaya referensi: kartu hijau pucat dengan ikon
 * orang, judul, chip status, dan maskot saat belum ada laporan.
 * Daftar outcome tetap tampil di bawahnya bila sudah ada laporan.
 */
export default function VisitResultsPanel(props: { evalData: any }) {
  const outcomes = () => props.evalData?.outcomes ?? [];
  return (
    <section class="eval-hero" aria-label="Hasil Kunjungan">
      <div class="eval-hero-top">
        <span class="eval-hero-icon" aria-hidden="true">
          <IconUsers size={26} />
        </span>
        <div class="eval-hero-texts">
          <h2 class="eval-hero-title">Hasil Kunjungan</h2>
          <Show when={props.evalData}>
            {(ev) => (
              <>
                <div class="eval-hero-chips">
                  <For each={ev().counts ?? []}>
                    {(c: any) => (
                      <span class={`chip chip-${taskStatusTone(c.status)}`}>
                        {taskStatusLabel(c.status)}: {c.n}
                      </span>
                    )}
                  </For>
                </div>
                <Show when={outcomes().length === 0}>
                  <p class="small muted eval-hero-empty">
                    Belum ada laporan dari kader.
                  </p>
                </Show>
              </>
            )}
          </Show>
        </div>
        <Show when={outcomes().length === 0}>
          <img
            class="eval-hero-mascot"
            src={mascotTired}
            alt=""
            aria-hidden="true"
          />
        </Show>
      </div>
      <Show when={outcomes().length > 0}>
        <div class="eval-hero-outcomes">
          <For each={outcomes()}>
            {(o: any) => (
              <div class="eval-hero-outcome-row">
                <span>{outcomeLabel(o.outcome_code)}</span>
                <strong class="num">{o.n}</strong>
              </div>
            )}
          </For>
        </div>
      </Show>
    </section>
  );
}
