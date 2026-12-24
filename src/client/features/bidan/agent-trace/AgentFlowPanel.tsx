import { For, Show } from "solid-js";
import { parseJson, TOOL_NAME_LABEL } from "@client/lib/format";
import { agentNodeTone } from "@client/features/bidan/agent-trace/agentNodeTone";

/**
 * Isi popup "Cara agen menyusun daftar": lima langkah berbahasa polos
 * (node nomor, fakta sebagai kalimat teks), catatan agen sebagai
 * paragraf penutup, dan satu baris mode. Raw trace / nama tool teknis
 * TIDAK ditampilkan di UI bidan — data tool_calls tetap tersimpan di
 * server untuk audit.
 */
export default function AgentFlowPanel(props: {
  toolCalls: any[];
  agentRun: any;
}) {
  const narrative = () =>
    (parseJson(props.agentRun?.output_summary) as any)?.agent_narrative as
      string | undefined;
  const modeSentence = () => {
    if (!props.agentRun) return null;
    return props.agentRun.mode === "DETERMINISTIC_FALLBACK"
      ? "Mode aturan tetap — data yang sama menghasilkan daftar yang sama."
      : "Dibantu AI untuk membaca data — daftarnya tetap dari hitungan aturan dan tetap menunggu persetujuan bidan.";
  };

  return (
    <div>
      <p class="small muted" style={{ "margin-top": 0 }}>
        Agen hanya menyusun daftar dari catatan yang sudah dikonfirmasi. Agen
        tidak mengirim pesan ke kader atau ibu dan tidak memutuskan rujukan —
        daftar ini menunggu keputusan Anda per anak.
      </p>
      <Show
        when={props.toolCalls.length > 0}
        fallback={
          <p class="small muted">
            Belum ada jejak pindaian — jalankan pindaian untuk menyusun daftar.
          </p>
        }
      >
        <div class="agent-flow">
          <For each={props.toolCalls}>
            {(tc: any, i) => (
              <div class="agent-step">
                <span
                  class={`agent-node ${agentNodeTone(tc.tool_name)}`}
                  style={{ "font-weight": 700 }}
                >
                  {i() + 1}
                </span>
                <div style={{ flex: "1", "min-width": "0" }}>
                  <strong>
                    {tc.step?.title ??
                      TOOL_NAME_LABEL[tc.tool_name] ??
                      tc.tool_name}
                  </strong>
                  <Show when={tc.step?.description}>
                    <div class="small muted" style={{ "margin-top": "2px" }}>
                      {tc.step.description}
                    </div>
                  </Show>
                  <Show when={(tc.step?.facts ?? []).length > 0}>
                    <div class="small trace-facts-line">
                      {tc.step.facts
                        .map((f: any) => `${f.label} ${f.value}`)
                        .join(" · ")}
                    </div>
                  </Show>
                </div>
              </div>
            )}
          </For>
        </div>
      </Show>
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
      <Show when={modeSentence()}>
        {(s) => <p class="small muted agent-mode-line">{s()}</p>}
      </Show>
    </div>
  );
}
