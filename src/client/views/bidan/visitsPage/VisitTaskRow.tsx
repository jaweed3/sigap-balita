import { For, Show } from "solid-js";
import BabyAvatar from "../../../components/BabyAvatar";
import { FlagIcon } from "../../../components/Icons";
import {
  ageLabel,
  childDisplayName,
  FLAG_LABELS,
  motherLabel,
  parseJson,
  taskStatusLabel,
  taskStatusTone,
} from "../../../lib/format";
import { prioColor } from "./prioColor";

export default function VisitTaskRow(props: {
  task: any;
  isTop: boolean;
  busy: boolean;
  onOpenTask: (taskId: string) => void;
  onApproveRequest: (task: any) => void;
  onPostponeRequest: (task: any) => void;
}) {
  const t = () => props.task;
  return (
    <div class={`list-row ${props.isTop ? "priority-top" : ""}`}>
      <div class="list-row-main">
        <button
          type="button"
          class="row-link"
          onClick={() => props.onOpenTask(t().id)}
        >
          <BabyAvatar child={t()} size={48} />
          <div style={{ "min-width": "0" }}>
            <div class="row-title">
              <span>{childDisplayName(t())}</span>
            </div>
            <div class="row-sub">
              {motherLabel(t())} · {ageLabel(t().date_of_birth)} · {t().rt_rw}
            </div>
            <Show when={t().context_line}>
              <div
                class="small"
                style={{
                  "margin-top": "6px",
                  color: "var(--ink-soft)",
                  "max-width": "560px",
                }}
              >
                {t().context_line}
              </div>
            </Show>
            <Show when={parseJson(t().reason_flags)?.length}>
              <div class="reason-chips">
                <For
                  each={(parseJson(t().reason_flags) as any[])
                    .filter((f: any) => f.code !== "AGE_UNDER_12MO")
                    .slice(0, 3)}
                >
                  {(f: any) => (
                    <span
                      class={`reason-chip ${f.code === "SOURCE_MARKER_BGM" ? "rose" : ""}`}
                    >
                      <FlagIcon code={f.code} size={13} />
                      {FLAG_LABELS[f.code] ?? f.code}
                    </span>
                  )}
                </For>
              </div>
            </Show>
          </div>
        </button>

        <div class="row-actions">
          <Show when={props.isTop}>
            <span class="reason-chip rose">Prioritas tertinggi</span>
          </Show>
          <Show when={t().priority_score}>
            <span
              style={{
                display: "inline-flex",
                "align-items": "center",
                gap: "6px",
              }}
              title={`Skor prioritas agen: ${t().priority_score}`}
            >
              <span class="prio-meter">
                <span
                  style={{
                    width: `${Math.min(100, t().priority_score)}%`,
                    background: prioColor(t().priority_score),
                  }}
                />
              </span>
              <span class="small muted num">{t().priority_score}</span>
            </span>
          </Show>
          <span class={`chip chip-${taskStatusTone(t().status)}`}>
            {taskStatusLabel(t().status)}
          </span>
          <Show when={t().status === "PENDING_MIDWIFE_APPROVAL"}>
            <button
              class="btn btn-sm"
              disabled={props.busy}
              onClick={() => props.onApproveRequest(t())}
            >
              Setujui
            </button>
            <button
              class="btn btn-outline btn-sm"
              disabled={props.busy}
              onClick={() => props.onPostponeRequest(t())}
            >
              Tunda
            </button>
          </Show>
        </div>
      </div>
    </div>
  );
}
