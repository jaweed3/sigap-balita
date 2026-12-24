import { createSignal, onMount } from "solid-js";
import type { Role } from "@shared/types";
import { bidanApi } from "@client/api";
import AgentModeIndicator from "@client/components/AgentModeIndicator";

/** Indikator mode pada permukaan Mode Agen. Bidan melihat mode pindaian
 *  terakhir dari /agent-trace; kader memakai jalur aturan tetap yang memang
 *  dipakai /agent/ask untuk peran itu. */
export default function AgentStatusStrip(props: { role: Role }) {
  const [mode, setMode] = createSignal<string | null>(null);

  onMount(() => {
    if (props.role !== "BIDAN") return;
    void bidanApi
      .agentTrace()
      .then((t) => setMode(t.agentRun?.mode ?? null))
      .catch(() => setMode(null));
  });

  return (
    <div class="agent-mode-status">
      {props.role === "BIDAN" ? (
        <AgentModeIndicator mode={mode()} />
      ) : (
        <div class="agent-mode-indicator is-deterministic" role="status">
          <span class="agent-mode-indicator-dot" aria-hidden="true" />
          <div>
            <div class="agent-mode-indicator-head">
              <strong>Mode aturan tetap</strong>
              <span class="chip chip-teal">Data terstruktur</span>
            </div>
            <p class="small muted" style={{ margin: "3px 0 0" }}>
              Tanya Melati untuk kader dijawab dari data posyandu memakai aturan
              tetap, tanpa model bahasa dan tanpa mengubah tugas.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
