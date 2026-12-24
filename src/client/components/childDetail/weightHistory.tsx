import { For, Show } from "solid-js";
import WeightChart from "@client/components/WeightChart";
import { fmtDateOnly, fmtDelta } from "@client/lib/format";

interface WeightHistoryProps {
  measurements: any[];
}

/** Grafik berat badan dan riwayat penimbangan (terbaru di atas). */
export default function WeightHistory(props: WeightHistoryProps) {
  const ms = () => props.measurements;

  return (
    <>
      <div class="monitor-section-title" style={{ "margin-top": "16px" }}>
        Grafik Berat Badan — naik / turun per bulan
      </div>
      <Show
        when={ms().length > 0}
        fallback={<p class="small muted">Belum ada catatan penimbangan.</p>}
      >
        <WeightChart measurements={ms()} />
      </Show>

      <Show when={ms().length > 0}>
        <div class="monitor-section-title" style={{ "margin-top": "14px" }}>
          Riwayat Penimbangan
        </div>
        <div class="meas-table">
          <For each={[...ms()].reverse()}>
            {(m: any) => (
              <div class="meas-row">
                <span class="num">{fmtDateOnly(m.measured_date)}</span>
                <span class="num">
                  <b>{Number(m.weight_kg).toFixed(2)} kg</b>
                </span>
                <Show when={m.height_cm}>
                  <span class="num muted">
                    {Number(m.height_cm).toFixed(1)} cm
                  </span>
                </Show>
                <span class="small muted">
                  {m.assessment?.label}
                  <Show when={m.assessment?.delta_kg != null}>
                    {" "}
                    ({fmtDelta(m.assessment.delta_kg)})
                  </Show>
                </span>
              </div>
            )}
          </For>
        </div>
      </Show>
    </>
  );
}
