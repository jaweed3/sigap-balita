import { For, Show } from "solid-js";
import { parseJson, taskStatusLabel, taskStatusTone } from "@client/lib/format";

interface StatusAlertsProps {
  child: any;
}

/** Alasan perlu perhatian + status kunjungan bulan berjalan. */
export default function StatusAlerts(props: StatusAlertsProps) {
  const c = () => props.child;

  return (
    <>
      <Show when={(c().attention_reasons ?? []).length > 0}>
        <div class="monitor-box warn" style={{ "margin-top": "14px" }}>
          <strong class="small">Kenapa perlu perhatian</strong>
          <ul
            class="small"
            style={{
              margin: "6px 0 0",
              "padding-left": "18px",
              color: "var(--ink-soft)",
            }}
          >
            <For each={c().attention_reasons}>
              {(r: string) => <li>{r}</li>}
            </For>
          </ul>
        </div>
      </Show>

      <Show when={c().active_task}>
        {(t) => (
          <div class="monitor-box warn" style={{ "margin-top": "14px" }}>
            <div
              style={{
                display: "flex",
                "justify-content": "space-between",
                "align-items": "center",
                gap: "8px",
              }}
            >
              <strong class="small">Kunjungan bulan ini</strong>
              <span class={`chip chip-${taskStatusTone(t().status)}`}>
                {taskStatusLabel(t().status)}
              </span>
            </div>
            <div class="small" style={{ "margin-top": "4px" }}>
              {(parseJson(t().reason_flags) as any[])
                .map((f: any) => f.detail)
                .join(" · ")}
            </div>
          </div>
        )}
      </Show>
    </>
  );
}
