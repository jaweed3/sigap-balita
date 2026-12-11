import { createSignal, For, onMount, Show } from "solid-js";
import { api, bidanApi, unwrap, type ImportRunDetail } from "../../api";
import { IconAgent, IconBot, FlagIcon, ToolIcon } from "../../components/Icons";
import mascotCalm from "../../assets/mascot-calm.webp"; // tenang — tidak ada alasan terdeteksi
import { parseJson, TOOL_NAME_LABEL } from "../../lib/format";
import AgentBriefPanel from "./AgentBriefPanel";
import type { ActFn, AgentBrief } from "./types";

/** Warna node flow agen: approval menunggu bidan (amber), orkestrasi LLM (violet), sisanya emerald. */
function agentNodeTone(toolName: string): string {
  return toolName === "request_midwife_approval"
    ? "amber"
    : toolName === "llm_orchestration"
      ? "violet"
      : "";
}

interface AgentTracePageProps {
  data: any;
  busy: boolean;
  act: ActFn;
}

/**
 * Baris status singkat data impor di halaman ini. Urusan impor SENGAJA
 * di halaman Impor Data terpisah — di sini hanya status terakhirnya,
 * supaya bidan melihat prasyarat pindaian tanpa mencampur dua urusan.
 * `undefined` = belum dimuat (strip tidak tampil dulu).
 */
function ImportStatusStrip() {
  const [detail, setDetail] = createSignal<ImportRunDetail | null | undefined>(
    undefined,
  );
  onMount(async () => {
    try {
      setDetail((await bidanApi.latestImport()).importRun);
    } catch {
      setDetail(null);
    }
  });
  const run = () => detail()?.importRun;
  const confirmed = () =>
    run()?.status === "CONFIRMED" || run()?.status === "IMPORTED";
  return (
    <Show when={detail() !== undefined}>
      <div
        class="panel"
        style={{
          display: "flex",
          "align-items": "center",
          gap: "12px",
          "flex-wrap": "wrap",
        }}
      >
        <div style={{ flex: "1", "min-width": "220px" }}>
          <strong>Data yang dipindai</strong>
          <div class="small muted">
            <Show
              when={run()}
              fallback="Belum ada data impor — unggah data register dulu sebelum agen bisa memindai."
            >
              {(r) => (
                <>
                  Impor periode <span class="num">{r().period_label}</span>{" "}
                  {confirmed()
                    ? "sudah dikonfirmasi dan siap dipindai."
                    : "belum dikonfirmasi — agen tidak akan berjalan sampai Bidan menekan Konfirmasi impor."}
                </>
              )}
            </Show>
          </div>
        </div>
        <span
          class={`chip ${
            !run() ? "chip-grey" : confirmed() ? "chip-teal" : "chip-amber"
          }`}
        >
          {!run()
            ? "Belum ada data"
            : confirmed()
              ? "Terkonfirmasi"
              : "Menunggu konfirmasi"}
        </span>
        <a class="btn btn-outline btn-sm" href="#/import">
          Buka Impor Data
        </a>
      </div>
    </Show>
  );
}

/** Halaman Pindaian Agen: ringkasan siklus paling atas, alur berbahasa polos, alasan flag, SKDN. Impor data tinggal di halamannya sendiri. */
export default function AgentTracePage(props: AgentTracePageProps) {
  const data = () => props.data;
  const busy = () => props.busy;
  const act = props.act;
  const [showRawTrace, setShowRawTrace] = createSignal(false);

  return (
    <>
      <p class="small muted" style={{ "margin-top": 0 }}>
        Agen memindai data impor terakhir, lalu menyusun daftar anak yang perlu
        dikunjungi. Hasilnya selalu menunggu persetujuan Bidan per anak di
        halaman Perlu Kunjungan — agen tidak mengirim pesan apa pun sendiri.
      </p>

      <ImportStatusStrip />

      <Show when={data().agent_brief}>
        {(brief) => <AgentBriefPanel brief={brief() as AgentBrief} />}
      </Show>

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
          <div
            style={{ display: "flex", "align-items": "center", gap: "10px" }}
          >
            <span class="agent-node violet">
              <IconBot size={20} />
            </span>
            <div>
              <strong>Alur kerja agen</strong>
              <div class="small muted">
                <span class="num">{data().cycle.period_label}</span> ·{" "}
                {(data().toolCalls ?? []).length} langkah — dari data masuk
                sampai daftar menunggu persetujuan Bidan
              </div>
            </div>
          </div>
          <div style={{ display: "flex", gap: "8px", "align-items": "center" }}>
            <span
              class="chip chip-teal"
              title={
                data().agentRun?.mode === "DETERMINISTIC_FALLBACK"
                  ? "Hasil dari aturan tetap — data yang sama menghasilkan daftar yang sama"
                  : "Dibantu AI untuk membaca data — daftarnya tetap dari hitungan aturan dan tetap menunggu persetujuan Bidan"
              }
            >
              {data().agentRun?.mode === "DETERMINISTIC_FALLBACK"
                ? "Aturan tetap"
                : "Dibantu AI"}
            </span>
            <button
              type="button"
              class="btn btn-sm"
              disabled={busy()}
              title="Jalankan ulang pindaian agen atas data impor terakhir"
              onClick={() =>
                act(
                  async () =>
                    unwrap(
                      api.api.agent.run.post({
                        period: data().cycle.period_label,
                      }) as any,
                    ),
                  "Agen selesai memindai. Antrean kunjungan baru menunggu persetujuan bidan.",
                )
              }
            >
              <IconAgent /> Pindai ulang
            </button>
          </div>
        </div>

        <Show
          when={(data().toolCalls ?? []).length > 0}
          fallback={
            <div class="small muted" style={{ padding: "10px 0" }}>
              Belum ada jejak — jalankan agen untuk memindai register.
            </div>
          }
        >
          <div class="agent-flow">
            <For each={data().toolCalls ?? []}>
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
                        <div
                          class="small muted"
                          style={{ "margin-top": "2px" }}
                        >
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
                      <Show when={showRawTrace()}>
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
            (parseJson(data().agentRun?.output_summary) as any)?.agent_narrative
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
                  (parseJson(data().agentRun?.output_summary) as any)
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
            onClick={() => setShowRawTrace(!showRawTrace())}
          >
            {showRawTrace() ? "Sembunyikan detail teknis" : "Detail teknis"}
          </button>
        </div>
      </div>

      <div class="split-2">
        <div class="panel">
          <h2>Kenapa anak masuk daftar kunjungan</h2>
          <Show
            when={(data().flag_breakdown ?? []).length > 0}
            fallback={
              <div
                style={{
                  display: "flex",
                  "align-items": "center",
                  gap: "10px",
                  padding: "8px 0",
                }}
              >
                <img
                  src={mascotCalm}
                  alt=""
                  class="mascot-img"
                  width="56"
                  height="56"
                />
                <span class="muted small">Tidak ada alasan terflag.</span>
              </div>
            }
          >
            <For each={data().flag_breakdown ?? []}>
              {(f: any) => (
                <div class="flag-break-row">
                  <span
                    style={{
                      color:
                        f.code === "SOURCE_MARKER_BGM"
                          ? "var(--rose)"
                          : "var(--amber)",
                      display: "grid",
                      "place-items": "center",
                    }}
                  >
                    <FlagIcon code={f.code} size={17} />
                  </span>
                  <div style={{ "min-width": "0" }}>
                    <span class="small">{f.label}</span>
                    <div class="flag-bar">
                      <span
                        style={{
                          width: `${(f.count / Math.max(1, ...(data().flag_breakdown ?? []).map((x: any) => x.count))) * 100}%`,
                        }}
                      />
                    </div>
                  </div>
                  <strong class="num">{f.count}</strong>
                </div>
              )}
            </For>
          </Show>
        </div>

        <div class="panel">
          <h2>
            SKDN <span class="num">{data().cycle.period_label}</span>
          </h2>
          <Show
            when={data().summary}
            fallback={<div class="muted small">—</div>}
          >
            {(s) => (
              <div class="skdn-grid">
                <For
                  each={
                    [
                      ["S", s().S],
                      ["K", s().K],
                      ["D", s().D],
                      ["N", s().N],
                    ] as const
                  }
                >
                  {([label, value]) => (
                    <div>
                      <div
                        class="num"
                        style={{
                          "font-size": "26px",
                          "font-weight": 700,
                          color: "var(--emerald-deep)",
                        }}
                      >
                        {value}
                      </div>
                      <div class="small muted">{label}</div>
                    </div>
                  )}
                </For>
              </div>
            )}
          </Show>
          <Show when={data().summary}>
            {(s) => (
              <div class="small muted num" style={{ "margin-top": "12px" }}>
                D/S {s().dPerS ?? "—"}% · D/K {s().dPerK ?? "—"}% · N/D{" "}
                {s().nPerD ?? "—"}% — artinya di Panduan → SKDN
              </div>
            )}
          </Show>
        </div>
      </div>
    </>
  );
}
