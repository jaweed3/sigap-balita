import { For, Show } from "solid-js";
import { bidanApi } from "@client/api";
import BabyAvatar from "@client/components/BabyAvatar";
import { IconUsers } from "@client/components/Icons";
import { draftFollowUpMessage } from "@shared/followUp";
import {
  childDisplayName,
  fmtDateOnly,
  motherLabel,
  outcomeLabel,
  parseJson,
} from "@client/lib/format";
import { ABSENCE_REASON_LABELS } from "@shared/types";
import type { ActFn } from "@client/features/bidan/shared/types";
import AccordionSection from "@client/features/bidan/eval/AccordionSection";

interface ParentFollowUpPanelProps {
  taskOutcomes: any[];
  posyanduName?: string;
  busy: boolean;
  act: ActFn;
  draftFor: string | null;
  draftTexts: Record<string, string>;
  onToggleDraft: (taskId: string) => void;
  onDraftInput: (taskId: string, value: string) => void;
  /** Dipanggil sesudah kirim berhasil — halaman memuat ulang log WA. */
  onSent?: () => void;
}

export default function ParentFollowUpPanel(props: ParentFollowUpPanelProps) {
  const outcomes = () => props.taskOutcomes ?? [];
  const summary = () =>
    outcomes().length > 0
      ? `${outcomes().length} hasil kunjungan menunggu tindak lanjut`
      : "Tidak ada hasil kunjungan untuk ditindaklanjuti.";

  return (
    <AccordionSection
      icon={<IconUsers size={20} />}
      title="Tindak lanjut orang tua"
      summary={summary()}
    >
      <Show
        when={outcomes().length > 0}
        fallback={
          <p class="small muted" style={{ margin: 0 }}>
            Tidak ada hasil kunjungan untuk ditindaklanjuti.
          </p>
        }
      >
        <For each={outcomes()}>
          {(o: any) => {
            const makeDraft = () =>
              draftFollowUpMessage({
                outcomeCode: o.outcome_code,
                motherName: o.mother_name,
                childName: o.child_name,
                posyanduName: props.posyanduName,
                reasonFlags: parseJson(o.reason_flags),
              });
            return (
              <div
                style={{
                  padding: "10px 0",
                  "border-bottom": "1px solid var(--line)",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    "align-items": "center",
                    gap: "10px",
                    "flex-wrap": "wrap",
                  }}
                >
                  <BabyAvatar child={o} size={40} />
                  <div style={{ flex: "1", "min-width": "160px" }}>
                    <strong>{childDisplayName(o)}</strong>
                    <div class="small muted">
                      {motherLabel(o)} · {o.rt_rw} · kader {o.kader_label}
                      {o.period_label ? ` · siklus ${o.period_label}` : ""}
                      {o.absence_reason
                        ? ` · alasan: ${ABSENCE_REASON_LABELS[o.absence_reason as keyof typeof ABSENCE_REASON_LABELS] ?? o.absence_reason}`
                        : ""}
                      {o.promised_date
                        ? ` · janji: ${fmtDateOnly(o.promised_date)}`
                        : ""}
                    </div>
                  </div>
                  <span class="chip chip-teal">
                    {outcomeLabel(o.outcome_code)}
                  </span>
                  <button
                    type="button"
                    class="btn btn-outline btn-sm"
                    onClick={() => props.onToggleDraft(o.task_id)}
                  >
                    {props.draftFor === o.task_id ? "Tutup draf" : "Draf WA"}
                  </button>
                </div>
                <Show when={props.draftFor === o.task_id}>
                  <div style={{ "margin-top": "10px" }}>
                    <textarea
                      rows={4}
                      style={{
                        width: "100%",
                        padding: "10px",
                        border: "1px solid var(--line-strong)",
                        "border-radius": "10px",
                        "font-family": "inherit",
                        "font-size": "13.5px",
                        background: "var(--surface)",
                      }}
                      value={props.draftTexts[o.task_id] ?? makeDraft()}
                      onInput={(e) =>
                        props.onDraftInput(o.task_id, e.currentTarget.value)
                      }
                    />
                    <div
                      style={{
                        display: "flex",
                        "align-items": "center",
                        gap: "8px",
                        "margin-top": "8px",
                        "flex-wrap": "wrap",
                      }}
                    >
                      <button
                        type="button"
                        class="btn btn-sm"
                        disabled={props.busy}
                        onClick={() =>
                          void props
                            .act(
                              async () =>
                                bidanApi.sendFollowUp(
                                  o.task_id,
                                  props.draftTexts[o.task_id] ?? makeDraft(),
                                ),
                              `Pesan tindak lanjut diproses untuk ${motherLabel(o)}.`,
                            )
                            .then(() => props.onSent?.())
                        }
                      >
                        Kirim via WhatsApp
                      </button>
                      <span class="small muted">
                        Draf agen — periksa & ubah dulu sebelum kirim.
                      </span>
                    </div>
                  </div>
                </Show>
              </div>
            );
          }}
        </For>
      </Show>
    </AccordionSection>
  );
}
