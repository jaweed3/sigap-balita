import { For, Show } from "solid-js";
import { IconClipboard } from "@client/components/Icons";
import {
  childDisplayName,
  fmtDateOnly,
  motherLabel,
  outcomeLabel,
  periodLabelHuman,
} from "@client/lib/format";
import AccordionSection from "@client/features/bidan/eval/AccordionSection";

export default function AgedTasksPanel(props: { evalData: any }) {
  const tasks = () => props.evalData?.aged_tasks ?? [];
  const summary = () =>
    tasks().length > 0
      ? `${tasks().length} kunjungan lewat janji atau terbuka 7 hari lebih`
      : "Tidak ada kunjungan yang lewat janji atau terbuka 7 hari lebih.";

  return (
    <AccordionSection
      icon={<IconClipboard size={20} />}
      title="Belum Selesai / Perlu Tindak Lanjut"
      summary={summary()}
    >
      <Show
        when={tasks().length > 0}
        fallback={
          <p class="small muted" style={{ margin: 0 }}>
            Tidak ada kunjungan yang lewat janji atau terbuka 7 hari lebih.
          </p>
        }
      >
        <For each={tasks()}>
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
                  {t.cycle_period_label
                    ? ` · siklus ${periodLabelHuman(t.cycle_period_label)}`
                    : ""}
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
    </AccordionSection>
  );
}
