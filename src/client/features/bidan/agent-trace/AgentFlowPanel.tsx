import { Show } from "solid-js";
import AgentModeIndicator from "@client/components/AgentModeIndicator";
import ToolTracePanel from "@client/features/bidan/agent-trace/ToolTracePanel";
import { toToolTraceEntry } from "@client/features/bidan/agent-trace/toolTraceView";
import { displayText } from "@client/lib/agentModeLabel";
import { parseJson } from "@client/lib/format";

/**
 * Isi popup "Cara agen menyusun daftar": indikator mode, jejak tool
 * dengan argumen tersaring dan hasil ringkas dari server, serta catatan
 * agen bila ada. Semua teks sudah bahasa bidan tanpa PII.
 */
export default function AgentFlowPanel(props: {
  toolCalls: any[];
  agentRun: any;
}) {
  const entries = () => props.toolCalls.map(toToolTraceEntry);
  const narrative = () =>
    displayText(
      (parseJson(props.agentRun?.output_summary) as any)?.agent_narrative,
    );

  return (
    <div>
      <p class="small muted" style={{ "margin-top": 0 }}>
        Agen hanya menyusun daftar dari catatan yang sudah dikonfirmasi. Agen
        tidak mengirim pesan ke kader atau ibu dan tidak memutuskan rujukan.
        Daftar ini menunggu keputusan Anda per anak.
      </p>
      <AgentModeIndicator mode={props.agentRun?.mode} />
      <ToolTracePanel entries={entries()} />
      <Show when={narrative()}>
        {(n) => (
          <div class="agent-narrative">
            <strong>Catatan agen untuk bidan</strong>
            <p class="small" style={{ "white-space": "pre-wrap" }}>
              {n()}
            </p>
          </div>
        )}
      </Show>
    </div>
  );
}
