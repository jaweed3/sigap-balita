import { For, Show } from "solid-js";
import { IconCalendar } from "@client/components/Icons";
import {
  childDisplayName,
  fmtDateOnly,
  motherLabel,
  outcomeLabel,
} from "@client/lib/format";
import AccordionSection from "@client/features/bidan/eval/AccordionSection";

export default function RealizationPanel(props: { evalData: any }) {
  const checks = () => props.evalData?.realization?.checks ?? [];
  const summary = () => {
    const r = props.evalData?.realization;
    if (!r || checks().length === 0)
      return "Belum ada outcome siklus sebelumnya untuk diverifikasi dari impor bulan ini.";
    const realized = checks().filter((c: any) => c.realized).length;
    return `${realized} dari ${checks().length} outcome ${r.previous_period} terbukti pada impor ${r.current_period}`;
  };

  return (
    <AccordionSection
      icon={<IconCalendar size={20} />}
      title="Outcome Bulan Lalu — Terjadi?"
      summary={summary()}
    >
      <Show
        when={checks().length > 0}
        fallback={
          <p class="small muted" style={{ margin: 0 }}>
            Belum ada outcome siklus sebelumnya untuk diverifikasi dari impor
            bulan ini.
          </p>
        }
      >
        <For each={checks()}>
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
    </AccordionSection>
  );
}
