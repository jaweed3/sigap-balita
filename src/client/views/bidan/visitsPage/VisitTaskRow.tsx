import { Show } from "solid-js";
import BabyAvatar from "../../../components/BabyAvatar";
import {
  ageLabel,
  childDisplayName,
  motherLabel,
  periodLabelHuman,
  taskStatusLabel,
  taskStatusTone,
} from "../../../lib/format";

/**
 * Satu baris antrean kunjungan. Alasan tampil sebagai kalimat biasa
 * (context_line) — tanpa chip alasan, meter skor, atau pill prioritas
 * yang mengulang informasi yang sama. Urgensi hanya aksen tipis +
 * label kecil PRIORITAS untuk tugas teratas.
 */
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
              <Show when={props.isTop}>
                <span class="row-priority-tag">Prioritas</span>
              </Show>
            </div>
            <div class="row-sub">
              {motherLabel(t())} · {ageLabel(t().date_of_birth)} · {t().rt_rw}
              <Show when={t().from_previous_cycle}>
                {" "}
                · siklus{" "}
                {t().cycle_period_label
                  ? periodLabelHuman(t().cycle_period_label)
                  : "sebelumnya"}
              </Show>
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
          </div>
        </button>

        <div class="row-actions">
          <Show when={t().priority_score}>
            <span
              class="row-score num"
              title={`Skor prioritas agen: ${t().priority_score}`}
            >
              Skor {t().priority_score}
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
