import { For, Show } from "solid-js";
import { api, unwrap } from "../../../api";
import { IconAgent, IconBot, ToolIcon } from "../../../components/Icons";
import { parseJson, TOOL_NAME_LABEL } from "../../../lib/format";
import type { ActFn } from "../types";
import { agentNodeTone } from "./agentNodeTone";

interface AgentFlowPanelProps {
  periodLabel: string;
  toolCalls: any[];
  agentRun: any;
  busy: boolean;
  act: ActFn;
  scanLabel: string;
  scanPeriod: string;
  showRawTrace: boolean;
  onToggleRawTrace: () => void;
}

export default function AgentFlowPanel(props: AgentFlowPanelProps) {
  return (
    <div class="panel">
      <div
        style={{
          display: "flex",
          "justify-content": "space-between",
          "align-items": "center",
          "flex-wrap": "wrap",
          gap: "12px",
        }}
      >
        <div style={{ display: "flex", "align-items": "center", gap: "10px" }}>
          <span class="agent-node violet">
            <IconBot size={20} />
          </span>
          <div>
            <strong>Alur kerja agen</strong>
            <div class="small muted">
              <span class="num">{props.periodLabel}</span> ·{" "}
              {props.toolCalls.length} langkah — dari data masuk sampai daftar
              menunggu persetujuan Bidan
            </div>
          </div>
        </div>
        <div style={{ display: "flex", gap: "8px", "align-items": "center" }}>
          <span
            class="chip chip-teal"
            title={
              props.agentRun?.mode === "DETERMINISTIC_FALLBACK"
                ? "Hasil dari aturan tetap — data yang sama menghasilkan daftar yang sama"
                : "Dibantu AI untuk membaca data — daftarnya tetap dari hitungan aturan dan tetap menunggu persetujuan Bidan"
            }
          >
            {props.agentRun?.mode === "DETERMINISTIC_FALLBACK"
              ? "Aturan tetap"
              : "Dibantu AI"}
          </span>
          <button
            type="button"
            class="btn btn-sm"
            disabled={props.busy}
            title="Jalankan pindaian agen atas data impor terkonfirmasi terakhir"
            onClick={() =>
              props.act(
                async () =>
                  unwrap(
                    api.api.agent.run.post({
                      period: props.scanPeriod,
                    }) as any,
                  ),
                "Agen selesai memindai. Antrean kunjungan baru menunggu persetujuan bidan.",
              )
            }
          >
            <IconAgent /> {props.scanLabel}
          </button>
        </div>
      </div>

      <Show
        when={props.toolCalls.length > 0}
        fallback={
          <div class="small muted" style={{ padding: "10px 0" }}>
            Belum ada jejak — jalankan agen untuk memindai register.
          </div>
        }
      >
        <div class="agent-flow">
          <For each={props.toolCalls}>
            {(tc: any, i) => {
              const out = parseJson(tc.output_summary) ?? {};
              return (
                <div class="agent-step">
                  <span class={`agent-node ${agentNodeTone(tc.tool_name)}`}>
                    <ToolIcon name={tc.tool_name} size={19} />
                  </span>
                  <div style={{ flex: "1", "min-width": "0" }}>
                    <div
                      style={{
                        display: "flex",
                        gap: "8px",
                        "align-items": "center",
                        "flex-wrap": "wrap",
                      }}
                    >
                      <strong>
                        {tc.step?.title ??
                          TOOL_NAME_LABEL[tc.tool_name] ??
                          tc.tool_name}
                      </strong>
                      <span class="small muted num">Langkah {i() + 1}</span>
                    </div>
                    <Show when={tc.step?.description}>
                      <div class="small muted" style={{ "margin-top": "2px" }}>
                        {tc.step.description}
                      </div>
                    </Show>
                    <Show when={(tc.step?.facts ?? []).length > 0}>
                      <div class="trace-facts">
                        <For each={tc.step.facts}>
                          {(f: any) => (
                            <span class="chip chip-teal num">
                              {f.label}: <b>{f.value}</b>
                            </span>
                          )}
                        </For>
                      </div>
                    </Show>
                    <Show when={props.showRawTrace}>
                      <div
                        class="small muted"
                        style={{
                          "font-family": "var(--font-mono)",
                          "margin-top": "6px",
                        }}
                      >
                        {tc.tool_name}() ·{" "}
                        {Object.entries(out)
                          .map(([k, v]) => `${k}: ${v}`)
                          .join(" · ")}
                      </div>
                    </Show>
                  </div>
                </div>
              );
            }}
          </For>
        </div>
      </Show>

      <Show
        when={
          (parseJson(props.agentRun?.output_summary) as any)?.agent_narrative
        }
      >
        <div
          class="agent-strip"
          style={{ "margin-bottom": 0, "margin-top": "14px" }}
        >
          <span class="agent-strip-icon">
            <IconBot size={20} />
          </span>
          <div style={{ flex: "1", "min-width": "220px" }}>
            <strong>Catatan agen untuk bidan</strong>
            <p
              class="small"
              style={{ margin: "4px 0 0", "white-space": "pre-wrap" }}
            >
              {
                (parseJson(props.agentRun?.output_summary) as any)
                  .agent_narrative
              }
            </p>
          </div>
        </div>
      </Show>

      <div style={{ "margin-top": "12px" }}>
        <button
          type="button"
          class="btn btn-outline btn-sm"
          onClick={() => props.onToggleRawTrace()}
        >
          {props.showRawTrace ? "Sembunyikan detail teknis" : "Detail teknis"}
        </button>
      </div>
    </div>
  );
}
