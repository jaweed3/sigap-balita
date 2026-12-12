import { For, Show } from "solid-js";
import {
  childDisplayName,
  fmtDateOnly,
  motherLabel,
  outcomeLabel,
} from "../../../lib/format";

export default function RealizationPanel(props: { evalData: any }) {
  return (
    <div class="panel">
      <h2>Outcome Bulan Lalu — Terjadi?</h2>
      <Show
        when={(props.evalData?.realization?.checks ?? []).length > 0}
        fallback={
          <p class="small muted" style={{ margin: 0 }}>
            Belum ada outcome siklus sebelumnya untuk diverifikasi dari impor
            bulan ini.
          </p>
        }
      >
        <div class="small muted" style={{ "margin-bottom": "8px" }}>
          {
            props.evalData.realization.checks.filter((c: any) => c.realized)
              .length
          }{" "}
          dari {props.evalData.realization.checks.length} outcome{" "}
          {props.evalData.realization.previous_period} terbukti pada impor{" "}
          {props.evalData.realization.current_period}.
        </div>
        <For each={props.evalData.realization.checks}>
          {(c: any) => (
            <div
              style={{
                display: "flex",
                "justify-content": "space-between",
                gap: "10px",
                padding: "8px 0",
                "border-bottom": "1px solid var(--line)",
              }}
            >
              <div>
                <strong>{childDisplayName(c)}</strong>
                <div class="small muted">
                  {motherLabel(c)} · {outcomeLabel(c.outcome_code)}
                  {c.promised_date
                    ? ` · janji ${fmtDateOnly(c.promised_date)}`
                    : ""}
                </div>
              </div>
              <span class={`chip ${c.realized ? "chip-teal" : "chip-rose"}`}>
                {c.realized
                  ? c.evidence
                  : `Belum terlihat di impor ${props.evalData.realization.current_period}`}
              </span>
            </div>
          )}
        </For>
      </Show>
    </div>
  );
}
