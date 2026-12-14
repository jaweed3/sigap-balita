import { For, Show } from "solid-js";
import { periodLabelHuman } from "../../../lib/format";

const TILE_DOTS = [
  "var(--emerald-bright)",
  "var(--amber)",
  "#2563EB",
  "var(--violet)",
];

/**
 * Kartu SKDN gaya referensi: judul SKDN + periode, empat ubin
 * S/K/D/N dengan titik warna, bar proporsi D/S, dan satu kalimat
 * gloss hitungan nyata. Ikon (i) menaut ke Panduan → SKDN.
 */
export default function SkdnPanel(props: {
  summary: any;
  periodLabel: string;
}) {
  const coverage = () => {
    const d = props.summary?.dPerS;
    if (d == null) return 0;
    return Math.max(0, Math.min(100, Number(d)));
  };

  return (
    <div class="panel" style={{ "margin-bottom": "0" }}>
      <div class="agent-hero-head">
        <h2 style={{ margin: 0 }}>
          SKDN {periodLabelHuman(props.periodLabel)}
        </h2>
        <a
          class="skdn-info"
          href="#/panduan"
          title="Artinya di Panduan → SKDN"
          aria-label="Artinya di Panduan → SKDN"
        >
          i
        </a>
      </div>
      <Show when={props.summary} fallback={<div class="muted small">—</div>}>
        {(s) => (
          <>
            <div class="skdn-grid">
              <For
                each={
                  [
                    ["Sasaran", s().S],
                    ["Buku KIA", s().K],
                    ["Ditimbang", s().D],
                    ["Naik", s().N],
                  ] as const
                }
              >
                {([label, value], i) => (
                  <div>
                    <span
                      class="skdn-tile-dot"
                      style={{ background: TILE_DOTS[i()] }}
                      aria-hidden="true"
                    />
                    <div class="num skdn-value">{value}</div>
                    <div class="small muted">{label}</div>
                  </div>
                )}
              </For>
            </div>
            <div class="skdn-progress" aria-hidden="true">
              <span style={{ width: `${coverage()}%` }} />
            </div>
            <p class="small skdn-gloss">
              {s().D} dari {s().S} anak terdaftar datang ditimbang bulan ini,
              dan {s().N} di antaranya naik beratnya.
            </p>
          </>
        )}
      </Show>
    </div>
  );
}
