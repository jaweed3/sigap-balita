import { For, Show } from "solid-js";
import mascotTired from "../../../assets/mascot-tired.webp"; // lelah menunggu — belum ada laporan kader
import {
  outcomeLabel,
  taskStatusLabel,
  taskStatusTone,
} from "../../../lib/format";

export default function VisitResultsPanel(props: { evalData: any }) {
  return (
    <div class="panel">
      <h2>Hasil Kunjungan</h2>
      <Show when={props.evalData}>
        {(ev) => (
          <>
            <div
              style={{
                display: "flex",
                gap: "8px",
                "flex-wrap": "wrap",
                "margin-bottom": "14px",
              }}
            >
              <For each={ev().counts ?? []}>
                {(c: any) => (
                  <span class={`chip chip-${taskStatusTone(c.status)}`}>
                    {taskStatusLabel(c.status)}: {c.n}
                  </span>
                )}
              </For>
            </div>
            <Show
              when={(ev().outcomes ?? []).length > 0}
              fallback={
                <div class="empty-state" style={{ padding: "12px" }}>
                  <img
                    src={mascotTired}
                    alt=""
                    class="mascot-img"
                    width="72"
                    height="72"
                  />
                  <div class="muted">Belum ada laporan dari kader.</div>
                </div>
              }
            >
              <For each={ev().outcomes ?? []}>
                {(o: any) => (
                  <div
                    style={{
                      display: "flex",
                      "justify-content": "space-between",
                      padding: "8px 0",
                      "border-bottom": "1px solid var(--line)",
                    }}
                  >
                    <span>{outcomeLabel(o.outcome_code)}</span>
                    <strong class="num">{o.n}</strong>
                  </div>
                )}
              </For>
            </Show>
          </>
        )}
      </Show>
    </div>
  );
}
