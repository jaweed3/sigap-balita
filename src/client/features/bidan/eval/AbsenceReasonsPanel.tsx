import { For, Show } from "solid-js";
import { IconAlertTriangle } from "@client/components/Icons";
import { ABSENCE_REASON_LABELS } from "@shared/types";
import AccordionSection from "@client/features/bidan/eval/AccordionSection";

export default function AbsenceReasonsPanel(props: { evalData: any }) {
  const reasons = () => props.evalData?.absence_reasons ?? [];
  const summary = () =>
    reasons().length > 0
      ? `${reasons().length} alasan tercatat bulan ini`
      : "Belum ada alasan tercatat dari kunjungan bulan ini.";

  return (
    <AccordionSection
      icon={<IconAlertTriangle size={20} />}
      iconTone="amber"
      title="Alasan Ibu Tidak Datang"
      summary={summary()}
    >
      <Show
        when={reasons().length > 0}
        fallback={
          <p class="small muted" style={{ margin: 0 }}>
            Belum ada alasan tercatat dari kunjungan bulan ini.
          </p>
        }
      >
        <For each={reasons()}>
          {(r: any) => (
            <div
              style={{
                display: "flex",
                "justify-content": "space-between",
                padding: "8px 0",
                "border-bottom": "1px solid var(--line)",
              }}
            >
              <span>
                {ABSENCE_REASON_LABELS[
                  r.absence_reason as keyof typeof ABSENCE_REASON_LABELS
                ] ?? r.absence_reason}
              </span>
              <strong class="num">{r.n}</strong>
            </div>
          )}
        </For>
      </Show>
      <p class="small muted" style={{ "margin-bottom": 0 }}>
        Agregat ini sinyal untuk memperbaiki layanan (jam buka, antrean,
        pengingat) — bukan penilaian terhadap ibu.
      </p>
    </AccordionSection>
  );
}
