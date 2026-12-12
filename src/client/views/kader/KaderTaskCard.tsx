import { For, Show } from "solid-js";
import BabyAvatar from "../../components/BabyAvatar";
import { FlagIcon } from "../../components/Icons";
import { taskContextLine } from "../../../shared/agentContext";
import {
  ageLabel,
  childDisplayName,
  fmtDateOnly,
  FLAG_LABELS,
  motherLabel,
  outcomeLabel,
  parseJson,
  taskStatusLabel,
  taskStatusTone,
} from "../../lib/format";
import { taskTiming } from "../../../shared/kaderSummary";
import { PARENT_REPLY_LABELS } from "../../../shared/types";

interface KaderTaskCardProps {
  task: any;
  selected: boolean;
  onOpen: (task: any) => void;
}

/** Kartu satu tugas kunjungan di daftar kader. */
export default function KaderTaskCard(props: KaderTaskCardProps) {
  const task = props.task;
  return (
    <button
      type="button"
      class={`kader-task-card ${props.selected ? "selected" : ""}`}
      style={{
        display: "flex",
        gap: "12px",
        "align-items": "flex-start",
        "text-align": "left",
      }}
      onClick={() => props.onOpen(task)}
    >
      <BabyAvatar child={task} size={52} />
      <div style={{ flex: "1", "min-width": "0" }}>
        <div
          style={{
            display: "flex",
            "justify-content": "space-between",
            "align-items": "center",
            gap: "8px",
          }}
        >
          <strong style={{ "font-size": "16px" }}>
            {childDisplayName(task)}
          </strong>
          <span class={`chip chip-${taskStatusTone(task.status)}`}>
            {taskStatusLabel(task.status)}
          </span>
        </div>
        <div class="small muted" style={{ "margin-top": "3px" }}>
          {motherLabel(task)} · {ageLabel(task.date_of_birth)} · {task.rt_rw}
          {task.dasawisma ? <> · {task.dasawisma}</> : null}
          {Number(task.outcome_count ?? 0) > 1 ? (
            <> · kunjungan ke-{task.outcome_count}</>
          ) : null}
        </div>
        <Show when={taskTiming(task).isOverdue}>
          <div
            class="small"
            style={{
              "margin-top": "4px",
              color: "var(--rose)",
              "font-weight": 700,
            }}
          >
            {taskTiming(task).promisePassed
              ? `Lewat janji ${fmtDateOnly(taskTiming(task).promisedDate)}`
              : `Belum selesai ${taskTiming(task).daysOpen} hari`}
          </div>
        </Show>
        <Show
          when={
            !taskTiming(task).isOverdue &&
            taskTiming(task).promisedDate &&
            (task.status === "RESCHEDULED" || task.status === "COMPLETED")
          }
        >
          <div class="small muted" style={{ "margin-top": "4px" }}>
            Janji: {fmtDateOnly(taskTiming(task).promisedDate)}
          </div>
        </Show>
        <Show when={task.reply_code}>
          <div
            class="small"
            style={{
              "margin-top": "4px",
              color:
                task.reply_code === "DANGER"
                  ? "var(--rose)"
                  : "var(--emerald-deep)",
              "font-weight": 600,
            }}
          >
            WA ibu: {PARENT_REPLY_LABELS[task.reply_code] ?? task.reply_code}
          </div>
        </Show>
        <div
          class="small"
          style={{ "margin-top": "5px", color: "var(--ink-soft)" }}
        >
          {taskContextLine(
            parseJson(task.reason_flags) ?? [],
            task.priority_score ?? 0,
          )}
        </div>
        <Show when={parseJson(task.reason_flags)?.length}>
          <div class="reason-chips">
            <For
              each={(parseJson(task.reason_flags) ?? [])
                .filter((f: { code: string }) => f.code !== "AGE_UNDER_12MO")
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
        <Show when={task.outcome_code}>
          <div
            class="small"
            style={{
              color: "var(--emerald-deep)",
              "font-weight": 600,
              "margin-top": "6px",
            }}
          >
            {outcomeLabel(task.outcome_code)}
          </div>
        </Show>
      </div>
    </button>
  );
}
