import { createMemo, For, Show } from "solid-js";
import { periodLabelHuman } from "../lib/format";

/**
 * Grafik berat badan — komponen presentasi murni.
 * Penilaian per titik (warna/label) datang dari backend
 * (`measurement.assessment`); komponen ini hanya menggambar koordinat.
 */
const TONE_HEX: Record<string, string> = {
  green: "#15803d",
  amber: "#b45309",
  red: "#be123c",
  grey: "#7a7f78",
};

export default function WeightChart(props: { measurements: any[] }) {
  const W = 640,
    H = 220,
    PL = 44,
    PR = 16,
    PT = 22,
    PB = 36;
  const geom = createMemo(() => {
    const ms = props.measurements;
    const weights = ms.map((m) => Number(m.weight_kg));
    let min = Math.min(...weights),
      max = Math.max(...weights);
    if (max - min < 1) {
      max += 0.5;
      min -= 0.5;
    }
    const pad = (max - min) * 0.12;
    min -= pad;
    max += pad;
    const x = (i: number) =>
      ms.length === 1
        ? PL + (W - PL - PR) / 2
        : PL + (i * (W - PL - PR)) / (ms.length - 1);
    const y = (w: number) => PT + ((max - w) / (max - min)) * (H - PT - PB);
    return {
      points: ms.map((m, i) => ({ m, x: x(i), y: y(Number(m.weight_kg)) })),
      min,
      max,
      yFor: y,
      line: ms.map((m, i) => `${x(i)},${y(Number(m.weight_kg))}`).join(" "),
    };
  });

  return (
    <div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        class="weight-chart"
        role="img"
        aria-label="Grafik berat badan balita per bulan"
      >
        <line
          x1={PL}
          y1={H - PB}
          x2={W - PR}
          y2={H - PB}
          stroke="var(--line-strong)"
        />
        <text
          x={PL - 6}
          y={geom().yFor(geom().max) + 4}
          text-anchor="end"
          class="chart-label"
        >
          {geom().max.toFixed(1)}
        </text>
        <text
          x={PL - 6}
          y={geom().yFor(geom().min) + 4}
          text-anchor="end"
          class="chart-label"
        >
          {geom().min.toFixed(1)}
        </text>
        <Show when={props.measurements.length > 1}>
          <polyline
            points={geom().line}
            fill="none"
            stroke="var(--emerald)"
            stroke-width="2.5"
            stroke-linejoin="round"
          />
        </Show>
        <For each={geom().points}>
          {(p) => (
            <>
              <circle
                cx={p.x}
                cy={p.y}
                r="6"
                fill={TONE_HEX[p.m.assessment?.tone ?? "grey"] ?? TONE_HEX.grey}
                stroke="#fff"
                stroke-width="2"
              >
                <title>{`${periodLabelHuman(p.m.period_label)} · ${Number(p.m.weight_kg).toFixed(2)} kg · ${p.m.assessment?.label ?? ""}`}</title>
              </circle>
              <text
                x={p.x}
                y={p.y - 12}
                text-anchor="middle"
                class="chart-value num"
              >
                {Number(p.m.weight_kg).toFixed(1)}
              </text>
              <text
                x={p.x}
                y={H - PB + 18}
                text-anchor="middle"
                class="chart-label num"
              >
                {periodLabelHuman(p.m.period_label)}
              </text>
            </>
          )}
        </For>
      </svg>
    </div>
  );
}
