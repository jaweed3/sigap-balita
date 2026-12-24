import { For, Show } from "solid-js";
import ReferralStepper from "@client/components/ReferralStepper";
import { outcomeLabel } from "@client/lib/format";
import { fmtWhen } from "@client/features/kader/task-detail/kaderTaskShared";

export default function OutcomeResultPanel(props: {
  task: any;
  outcomes: any[];
  referral: any | null | undefined;
}) {
  const task = () => props.task;
  return (
    <div
      style={{
        "margin-top": "12px",
        border: "1px solid var(--line)",
        "border-radius": "12px",
        padding: "12px 14px",
        background: "var(--surface-alt)",
      }}
    >
      <div class="outcome-group-label" style={{ "margin-top": "0" }}>
        {task().status === "ESCALATED"
          ? "Sudah dieskalasikan ke bidan"
          : "Hasil kunjungan"}
      </div>
      <Show
        when={props.outcomes.length > 0}
        fallback={
          <div>
            <Show when={task().outcome_code}>
              <div>{outcomeLabel(task().outcome_code)}</div>
            </Show>
            <Show when={task().outcome_notes_saved}>
              <div class="small muted">{task().outcome_notes_saved}</div>
            </Show>
          </div>
        }
      >
        <For each={props.outcomes}>
          {(o: any) => (
            <div style={{ "margin-bottom": "6px" }}>
              <div>
                {outcomeLabel(o.outcome_code)}{" "}
                <span class="small muted">· {fmtWhen(o.reported_at)}</span>
              </div>
              <Show when={o.notes}>
                <div class="small muted">{o.notes}</div>
              </Show>
            </div>
          )}
        </For>
      </Show>
      <Show when={task().status === "ESCALATED" && props.referral}>
        <div style={{ "margin-top": "10px" }}>
          <ReferralStepper
            stepIndex={props.referral.step_index ?? 0}
            rejected={props.referral.status === "REJECTED"}
          />
          <div class="small muted">
            Status ini hanya bisa diubah bidan/puskesmas — kader tidak perlu
            bertindak lagi.
          </div>
        </div>
      </Show>
    </div>
  );
}
