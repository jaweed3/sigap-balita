import { For, Show } from "solid-js";
import BabyAvatar from "../../components/BabyAvatar";
import { FlagIcon } from "../../components/Icons";
import { taskContextLine } from "../../../shared/agentContext";
import { ageLabel, childDisplayName, FLAG_LABELS, motherLabel, outcomeLabel, parseJson, taskStatusLabel, taskStatusTone } from "../../lib/format";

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
      style={{ display: "flex", gap: "12px", "align-items": "flex-start", "text-align": "left" }}
      onClick={() => props.onOpen(task)}
    >
      <BabyAvatar child={task} size={52} />
      <div style={{ flex: "1", "min-width": "0" }}>
        <div style={{ display: "flex", "justify-content": "space-between", "align-items": "center", gap: "8px" }}>
          <strong style={{ "font-size": "16px" }}>{childDisplayName(task)}</strong>
          <span class={`chip chip-${taskStatusTone(task.status)}`}>{taskStatusLabel(task.status)}</span>
        </div>
        <div class="small muted" style={{ "margin-top": "3px" }}>
          {motherLabel(task)} · {ageLabel(task.date_of_birth)} · {task.rt_rw}
        </div>
        <div class="small" style={{ "margin-top": "5px", color: "var(--ink-soft)" }}>
          {taskContextLine(parseJson(task.reason_flags) ?? [], task.priority_score ?? 0)}
        </div>
        <Show when={parseJson(task.reason_flags)?.length}>
          <div class="reason-chips">
            <For each={(parseJson(task.reason_flags) as any[]).filter((f: any) => f.code !== "AGE_UNDER_12MO").slice(0, 3)}>
              {(f: any) => (
                <span class={`reason-chip ${f.code === "SOURCE_MARKER_BGM" ? "rose" : ""}`}>
                  <FlagIcon code={f.code} size={13} />
                  {FLAG_LABELS[f.code] ?? f.code}
                </span>
              )}
            </For>
          </div>
        </Show>
        <Show when={task.outcome_code}>
          <div class="small" style={{ color: "var(--emerald-deep)", "font-weight": 600, "margin-top": "6px" }}>
            {outcomeLabel(task.outcome_code)}
          </div>
        </Show>
      </div>
    </button>
  );
}
