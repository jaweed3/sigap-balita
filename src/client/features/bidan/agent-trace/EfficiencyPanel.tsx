import { For, Show } from "solid-js";
import type { EfficiencySummary } from "@shared/types";
import { percentId } from "@client/lib/format";
import { displayAssumption, displayText } from "@client/lib/agentModeLabel";

/**
 * Ringkasan efisiensi transparan (UNIDA-534): seluruh angka berasal dari
 * kontrak server. Label simulasi ditampilkan persis apa adanya, tanpa
 * klaim dampak terukur di lapangan.
 */
export default function EfficiencyPanel(props: {
  efficiency: EfficiencySummary | null;
}) {
  const e = () => props.efficiency;

  return (
    <section
      class="panel agent-efficiency"
      aria-labelledby="agent-efficiency-title"
    >
      <div class="agent-demo-head">
        <div>
          <h2 id="agent-efficiency-title" style={{ "margin-bottom": "4px" }}>
            Ringkasan efisiensi
          </h2>
          <p class="small muted" style={{ margin: 0 }}>
            Perbandingan skenario kunjungan terarah dan menyeluruh dari data
            demo sintetis.
          </p>
        </div>
      </div>

      <Show
        when={e()}
        fallback={
          <p class="small muted" style={{ margin: 0 }}>
            Belum ada ringkasan efisiensi. Jalankan pindaian agen dulu.
          </p>
        }
      >
        <p class="agent-simulation-label">{e()?.simulation_label}</p>

        <div class="agent-efficiency-grid">
          <div class="agent-efficiency-tile">
            <span class="small muted">Kunjungan terarah (antrean aktif)</span>
            <strong class="num">{e()?.targeted_visits ?? 0} kunjungan</strong>
            <span class="small muted num">
              Estimasi {percentId(e()?.targeted_hours ?? 0)} jam kader
            </span>
          </div>
          <div class="agent-efficiency-tile">
            <span class="small muted">Kunjungan menyeluruh</span>
            <strong class="num">{e()?.blanket_visits ?? 0} kunjungan</strong>
            <span class="small muted num">
              Estimasi {percentId(e()?.blanket_hours ?? 0)} jam kader
            </span>
          </div>
          <div class="agent-efficiency-tile is-accent">
            <span class="small muted">Selisih skenario</span>
            <strong class="num">{e()?.visits_saved ?? 0} kunjungan</strong>
            <span class="small muted num">
              {percentId(e()?.savings_percent ?? 0)} persen · estimasi{" "}
              {percentId(e()?.hours_saved ?? 0)} jam kader
            </span>
          </div>
        </div>

        <dl class="agent-efficiency-assumptions small">
          <div>
            <dt>Asumsi menit per kunjungan</dt>
            <dd class="num">{e()?.minutes_per_visit ?? 0} menit</dd>
          </div>
          <div>
            <dt>Definisi kunjungan menyeluruh</dt>
            <dd>{displayText(e()?.blanket_definition)}</dd>
          </div>
        </dl>

        <Show when={(e()?.assumptions ?? []).length > 0}>
          <details class="agent-efficiency-details">
            <summary>Seluruh asumsi dan batas simulasi</summary>
            <ul class="small">
              <For each={e()?.assumptions ?? []}>
                {(assumption) => <li>{displayAssumption(assumption)}</li>}
              </For>
            </ul>
          </details>
        </Show>
      </Show>
    </section>
  );
}
