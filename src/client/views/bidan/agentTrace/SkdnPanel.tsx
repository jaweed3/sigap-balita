import { For, Show } from "solid-js";

export default function SkdnPanel(props: {
  periodLabel: string;
  summary: any;
}) {
  return (
    <div class="panel">
      <h2>
        SKDN <span class="num">{props.periodLabel}</span>
      </h2>
      <Show when={props.summary} fallback={<div class="muted small">—</div>}>
        {(s) => (
          <div class="skdn-grid">
            <For
              each={
                [
                  ["S", s().S],
                  ["K", s().K],
                  ["D", s().D],
                  ["N", s().N],
                ] as const
              }
            >
              {([label, value]) => (
                <div>
                  <div
                    class="num"
                    style={{
                      "font-size": "26px",
                      "font-weight": 700,
                      color: "var(--emerald-deep)",
                    }}
                  >
                    {value}
                  </div>
                  <div class="small muted">{label}</div>
                </div>
              )}
            </For>
          </div>
        )}
      </Show>
      <Show when={props.summary}>
        {(s) => (
          <div class="small muted num" style={{ "margin-top": "12px" }}>
            D/S {s().dPerS ?? "—"}% · D/K {s().dPerK ?? "—"}% · N/D{" "}
            {s().nPerD ?? "—"}% — artinya di Panduan → SKDN
          </div>
        )}
      </Show>
    </div>
  );
}
