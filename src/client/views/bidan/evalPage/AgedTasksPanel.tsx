import { For, Show } from "solid-js";
import {
  childDisplayName,
  fmtDateOnly,
  motherLabel,
  outcomeLabel,
} from "../../../lib/format";

export default function AgedTasksPanel(props: { evalData: any }) {
  return (
    <div class="panel">
      <h2>Belum Selesai / Perlu Tindak Lanjut</h2>
      <Show
        when={(props.evalData?.aged_tasks ?? []).length > 0}
        fallback={
          <p class="small muted" style={{ margin: 0 }}>
            Tidak ada kunjungan yang lewat janji atau terbuka 7 hari lebih.
          </p>
        }
      >
        <For each={props.evalData?.aged_tasks ?? []}>
          {(t: any) => (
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
                <strong>{childDisplayName(t)}</strong>
                <div class="small muted">
                  {motherLabel(t)} · {t.rt_rw} · kader {t.kader_label}
                  {t.last_outcome_code
                    ? ` · terakhir: ${outcomeLabel(t.last_outcome_code)}`
                    : ""}
                </div>
              </div>
              <span class="chip chip-rose">
                {t.promised_date
                  ? `Lewat janji ${fmtDateOnly(t.promised_date)}`
                  : `Terbuka sejak ${fmtDateOnly(t.assigned_at)}`}
              </span>
            </div>
          )}
        </For>
      </Show>
    </div>
  );
}
