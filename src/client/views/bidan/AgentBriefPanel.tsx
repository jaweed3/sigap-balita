import { For, Show } from "solid-js";
import { IconBot, IconUsers } from "../../components/Icons";
import type { AgentBrief } from "./types";

function deltaPoints(
  now: number | null | undefined,
  before: number | null | undefined,
): string {
  if (now == null || before == null) return "";
  const d = Math.round((now - before) * 10) / 10;
  if (d === 0) return " (tetap)";
  return d > 0 ? ` (naik ${d})` : ` (turun ${Math.abs(d)})`;
}

/**
 * Panel "Ringkasan siklus ini" — rumahnya data agent_brief: before–after
 * siklus, penurunan cakupan per RT, dan beban kader per RT. Panel ini
 * tinggal di halaman Pindaian Agen (bersama alur & catatan agen); halaman
 * Perlu Kunjungan tidak memakai data ini sama sekali.
 */
export default function AgentBriefPanel(props: { brief: AgentBrief }) {
  const brief = () => props.brief;
  const suggestions = () => (brief().rt_load ?? []).filter((r) => r.suggestion);

  return (
    <section class="panel brief-panel" aria-label="Ringkasan siklus agen">
      <div class="brief-head">
        <span class="agent-node violet">
          <IconBot size={20} />
        </span>
        <div>
          <strong>Ringkasan siklus ini</strong>
          <div class="small muted">
            Periode <span class="num">{brief().period}</span> · hasil pindaian
            agen terakhir
          </div>
        </div>
      </div>

      <div class="brief-stats">
        <div>
          <div class="brief-value num">{brief().tasks_total}</div>
          <div class="small muted">
            anak terflag
            <Show when={brief().previous}>
              {(p) => (
                <>
                  {" "}
                  (sebelumnya <span class="num">
                    {p().tasks_total}
                  </span> pada <span class="num">{p().period}</span>)
                </>
              )}
            </Show>
          </div>
        </div>
        <div>
          <div class="brief-value num">{brief().pending}</div>
          <div class="small muted">menunggu keputusan bidan</div>
        </div>
        <div>
          <div class="brief-value num">{brief().summary?.dPerS ?? "—"}%</div>
          <div class="small muted">
            SKDN D/S
            {deltaPoints(
              brief().summary?.dPerS,
              brief().previous?.summary?.dPerS,
            )}
          </div>
        </div>
      </div>

      <Show when={brief().rt_drop}>
        {(rd) => (
          <div class="brief-warn small">
            Cakupan timbang paling turun di {rd().rt_rw}:{" "}
            <span class="num">
              {rd().rate_prev}% → {rd().rate_now}%
            </span>
          </div>
        )}
      </Show>

      <Show when={(brief().rt_load ?? []).length > 0}>
        <div class="brief-section-title">
          <IconUsers size={15} /> Pembagian kader per RT
        </div>
        <div class="brief-chips">
          <For each={brief().rt_load}>
            {(r) => (
              <span
                class={`reason-chip ${r.suggestion ? "rose" : ""}`}
                title={r.suggestion ?? undefined}
              >
                {r.rt_rw} · <span class="num">{r.pending}</span> tugas
                {r.kader_label ? ` · ${r.kader_label}` : ""}
              </span>
            )}
          </For>
        </div>
        <For each={suggestions()}>
          {(r) => <div class="brief-suggestion small">{r.suggestion}.</div>}
        </For>
      </Show>
    </section>
  );
}
