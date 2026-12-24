import { For, Show } from "solid-js";
import {
  AGENT_PLAN_STEPS,
  entriesForPlanStep,
  type PlanStepState,
} from "@client/features/bidan/agent-trace/agentPlan";
import type { ToolTraceEntry } from "@client/features/bidan/agent-trace/toolTraceView";

/**
 * Rencana agent berupa dekomposisi alur sistem yang benar-benar dijalankan
 * server, bukan reasoning model yang dikarang. Tiap langkah bisa dipilih
 * untuk menyorot tool trace terkait di bawahnya.
 */
export default function AgentPlanPanel(props: {
  states: PlanStepState[];
  selectedStepId: string | null;
  onSelectStep: (stepId: string) => void;
  running: boolean;
  hasTrace: boolean;
  entries: ToolTraceEntry[];
}) {
  const linkedCount = (stepId: string) =>
    entriesForPlanStep(props.entries, stepId).length;

  return (
    <section class="panel agent-plan" aria-labelledby="agent-plan-title">
      <div class="agent-demo-head">
        <div>
          <h2 id="agent-plan-title" style={{ "margin-bottom": "4px" }}>
            Rencana agen
          </h2>
          <p class="small muted" style={{ margin: 0 }}>
            Lima langkah alur sistem yang dijalankan server, bukan penalaran
            bebas model. Pilih langkah untuk melihat jejak tool yang terkait.
          </p>
        </div>
        <span
          class={`chip ${props.running ? "chip-amber" : "chip-teal"}`}
          role="status"
        >
          {props.running ? "Pindaian berjalan" : "Rencana siap"}
        </span>
      </div>

      <Show when={props.running}>
        <p class="agent-plan-live small" role="status" aria-live="polite">
          Pindaian sedang berjalan. Jejak tool lengkap tampil sesudah server
          menyelesaikan pindaian, lalu langkah yang selesai terhubung otomatis.
        </p>
      </Show>

      <ol class="agent-plan-list">
        <For each={AGENT_PLAN_STEPS}>
          {(step, index) => {
            const state = () => props.states[index()] ?? "todo";
            const selected = () => props.selectedStepId === step.id;
            return (
              <li>
                <button
                  type="button"
                  class="agent-plan-step"
                  classList={{
                    "is-done": state() === "done",
                    "is-active": state() === "active",
                    "is-selected": selected(),
                  }}
                  aria-current={state() === "active" ? "step" : undefined}
                  aria-pressed={selected()}
                  onClick={() => props.onSelectStep(step.id)}
                >
                  <span class="agent-plan-node" aria-hidden="true">
                    {state() === "done" ? "✓" : index() + 1}
                  </span>
                  <span class="agent-plan-copy">
                    <span class="agent-plan-label">
                      {step.label}
                      <Show when={state() === "active"}>
                        <span class="chip chip-amber">Sedang berjalan</span>
                      </Show>
                      <Show when={state() === "done" && props.hasTrace}>
                        <span class="chip chip-green">Ada di jejak</span>
                      </Show>
                    </span>
                    <span class="small muted">{step.detail}</span>
                    <span class="agent-plan-link small">
                      {state() === "done"
                        ? `Lihat ${linkedCount(step.id)} jejak tool terkait`
                        : "Belum ada jejak tool untuk langkah ini"}
                    </span>
                  </span>
                </button>
              </li>
            );
          }}
        </For>
      </ol>
    </section>
  );
}
