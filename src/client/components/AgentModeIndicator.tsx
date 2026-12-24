import { Show } from "solid-js";
import { agentModeInfo } from "@client/lib/agentModeLabel";

/**
 * Indikator mode aktif agent (LLM atau aturan tetap), dipakai di
 * halaman Pindaian Agen dan di Mode Agen. Fallback ditampilkan
 * terbuka sebagai ketahanan sistem, bukan disembunyikan.
 */
export default function AgentModeIndicator(props: {
  mode: string | null | undefined;
  note?: string;
}) {
  const info = () => agentModeInfo(props.mode);
  return (
    <div
      class="agent-mode-indicator"
      classList={{
        "is-llm": info().tone === "llm",
        "is-deterministic": info().tone === "deterministic",
      }}
      role="status"
    >
      <span class="agent-mode-indicator-dot" aria-hidden="true" />
      <div style={{ "min-width": "0" }}>
        <div class="agent-mode-indicator-head">
          <strong>{info().label}</strong>
          <Show when={props.mode === "LLM"}>
            <span class="chip chip-violet">Dibantu AI</span>
          </Show>
          <Show when={props.mode === "DETERMINISTIC_FALLBACK"}>
            <span class="chip chip-teal">Ketahanan sistem</span>
          </Show>
        </div>
        <p class="small muted" style={{ margin: "3px 0 0" }}>
          {info().description}
        </p>
        <Show when={props.note}>
          {(n) => (
            <p class="small muted" style={{ margin: "3px 0 0" }}>
              {n()}
            </p>
          )}
        </Show>
      </div>
    </div>
  );
}
