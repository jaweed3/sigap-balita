import { For, Show } from "solid-js";
import type {
  ToolArg,
  ToolTraceEntry,
} from "@client/features/bidan/agent-trace/toolTraceView";
import {
  AGENT_PLAN_STEPS,
  entriesForPlanStep,
} from "@client/features/bidan/agent-trace/agentPlan";

function ArgList(props: { title: string; items: ToolArg[] }) {
  return (
    <Show when={props.items.length > 0}>
      <div class="agent-trace-kv-wrap">
        <span class="agent-trace-kv-title">{props.title}</span>
        <dl class="agent-trace-kv">
          <For each={props.items}>
            {(item) => (
              <>
                <dt>{item.label}</dt>
                <dd>{item.value}</dd>
              </>
            )}
          </For>
        </dl>
      </div>
    </Show>
  );
}

/** Jejak tool yang sudah diterjemahkan server ke bahasa bidan, dilengkapi
 *  argumen teredaksi dan hasil ringkas tanpa PII maupun JSON mentah. */
export default function ToolTracePanel(props: {
  entries: ToolTraceEntry[];
  id?: string;
  highlightStepId?: string | null;
  onClearHighlight?: () => void;
}) {
  const linkedStep = () =>
    AGENT_PLAN_STEPS.find((s) => s.id === props.highlightStepId) ?? null;
  const visible = () =>
    props.highlightStepId
      ? entriesForPlanStep(props.entries, props.highlightStepId)
      : props.entries;

  return (
    <section
      class="panel agent-trace"
      id={props.id}
      aria-labelledby="agent-trace-title"
    >
      <div class="agent-demo-head">
        <div>
          <h2 id="agent-trace-title" style={{ "margin-bottom": "4px" }}>
            Jejak tool agen
          </h2>
          <p class="small muted" style={{ margin: 0 }}>
            Tool yang dipanggil server dengan argumen yang sudah disaring dan
            hasil ringkas. Tidak ada nama, nomor telepon, atau catatan pribadi.
          </p>
        </div>
        <Show when={linkedStep()}>
          <button
            type="button"
            class="btn btn-outline btn-sm"
            onClick={() => props.onClearHighlight?.()}
          >
            Tampilkan semua jejak
          </button>
        </Show>
      </div>

      <Show when={linkedStep()}>
        {(step) => (
          <p class="agent-trace-filter small" role="status" aria-live="polite">
            Menampilkan langkah: <strong>{step().label}</strong>
          </p>
        )}
      </Show>

      <Show
        when={visible().length > 0}
        fallback={
          <p class="small muted" style={{ margin: 0 }}>
            Belum ada jejak tool untuk langkah ini. Jalankan pindaian atau
            tampilkan semua jejak.
          </p>
        }
      >
        <ol class="agent-trace-list">
          <For each={visible()}>
            {(entry, index) => (
              <li
                class="agent-trace-entry"
                classList={{ "is-linked": !!props.highlightStepId }}
                data-trace-step={entry.planStepId ?? undefined}
              >
                <span
                  class="agent-trace-node"
                  classList={{ amber: entry.tone === "amber" }}
                  aria-hidden="true"
                >
                  {entry.stepNo || index() + 1}
                </span>
                <div class="agent-trace-body">
                  <div class="agent-trace-title-row">
                    <strong>{entry.title}</strong>
                    <span class="agent-tool-name">{entry.toolLabel}</span>
                  </div>
                  <Show when={entry.description}>
                    <p class="small muted" style={{ margin: "4px 0 0" }}>
                      {entry.description}
                    </p>
                  </Show>
                  <ArgList title="Argumen tersaring" items={entry.args} />
                  <ArgList title="Hasil ringkas" items={entry.facts} />
                </div>
              </li>
            )}
          </For>
        </ol>
      </Show>
    </section>
  );
}
