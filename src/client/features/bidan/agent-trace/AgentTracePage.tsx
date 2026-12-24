import { createSignal, onMount, Show } from "solid-js";
import { api, bidanApi, unwrap, type ImportRunDetail } from "@client/api";
import { periodLabelHuman } from "@client/lib/format";
import AgentBriefPanel from "@client/features/bidan/agent-trace/AgentBriefPanel";
import type { ActFn } from "@client/features/bidan/shared/types";
import AgentFlowModal from "@client/features/bidan/agent-trace/AgentFlowModal";
import FlagBreakdownPanel from "@client/features/bidan/agent-trace/FlagBreakdownPanel";
import SkdnPanel from "@client/features/bidan/agent-trace/SkdnPanel";

interface AgentTracePageProps {
  data: any;
  busy: boolean;
  act: ActFn;
}

/**
 * Halaman Pindaian Agen — layout referensi: hero hasil pindai +
 * statistik tumpang-tindih (kiri), kartu aksi + SKDN (kanan),
 * penyebab di bawah hero. Baris status hanya tampil bila impor
 * memblokir pindaian; cara kerja agen adalah popup atas permintaan.
 * Raw trace teknis tidak tampil di UI bidan (audit di server).
 */
export default function AgentTracePage(props: AgentTracePageProps) {
  const data = () => props.data;
  const busy = () => props.busy;
  const act = props.act;
  const [trace, setTrace] = createSignal<{
    agentRun: any;
    toolCalls: any[];
  }>({ agentRun: null, toolCalls: [] });
  const [latestImport, setLatestImport] = createSignal<
    ImportRunDetail | null | undefined
  >(undefined);
  const [showFlow, setShowFlow] = createSignal(false);

  onMount(() => {
    void (async () => {
      try {
        const t = await bidanApi.agentTrace();
        setTrace({
          agentRun: t.agentRun ?? null,
          toolCalls: (t.toolCalls ?? []) as any[],
        });
      } catch {
        setTrace({ agentRun: null, toolCalls: [] });
      }
    })();
    void (async () => {
      try {
        const d = (await bidanApi.latestImport()).importRun;
        setLatestImport(d);
      } catch {
        setLatestImport(null);
      }
    })();
  });

  const agentRun = () => trace().agentRun;
  const toolCalls = () => trace().toolCalls;
  const importRun = () => latestImport()?.importRun ?? null;
  const isConfirmed = () => {
    const s = importRun()?.status;
    return s === "CONFIRMED" || s === "IMPORTED";
  };
  const isBlocked = () => latestImport()?.validation.blocked === true;
  const scanBlocked = () => latestImport() !== undefined && !isConfirmed();

  const confirmedPeriod = (): string | null => {
    const r = importRun();
    if (!r) return null;
    return r.status === "CONFIRMED" || r.status === "IMPORTED"
      ? r.period_label
      : null;
  };
  const scanPeriod = () => confirmedPeriod() ?? data().cycle.period_label;
  const scanLabel = () => {
    const p = confirmedPeriod();
    return p && p !== data().cycle.period_label
      ? `Pindai periode ${p}`
      : "Pindai ulang";
  };

  const statusText = (): string => {
    const r = importRun();
    if (!r)
      return "Belum ada data impor — unggah data register dulu sebelum agen bisa memindai.";
    const period = periodLabelHuman(r.period_label);
    if (isBlocked())
      return `Data ${period} ditolak utuh dan belum bisa dikonfirmasi — perbaiki barisnya di Validasi Impor atau unggah ulang file yang benar. Agen berjalan lagi setelah ada impor terkonfirmasi terbaru.`;
    return `Data ${period} belum dikonfirmasi — agen tidak akan berjalan sampai Bidan menekan Konfirmasi impor.`;
  };

  function rescan() {
    void act(
      async () =>
        unwrap(api.api.agent.run.post({ period: scanPeriod() }) as any),
      "Agen selesai memindai. Antrean kunjungan baru menunggu persetujuan bidan.",
    );
  }

  return (
    <>
      <Show when={latestImport() !== undefined && !isConfirmed()}>
        <p class="agent-status-line" role="status">
          {statusText()}{" "}
          <a class="agent-status-link" href="#/import">
            Ke Impor Data
          </a>
        </p>
      </Show>

      <div class="agent-ref-layout">
        <div class="agent-ref-main">
          <AgentBriefPanel
            brief={data().agent_brief}
            periodLabel={data().cycle.period_label}
          />
          <FlagBreakdownPanel flagBreakdown={data().flag_breakdown ?? []} />
        </div>
        <div class="agent-ref-side">
          <div class="panel agent-ref-actions-panel">
            <div class="agent-ref-actions">
              <button
                type="button"
                id="agent-flow-trigger"
                class="btn btn-outline btn-sm"
                onClick={() => setShowFlow(true)}
              >
                Lihat cara agen bekerja
              </button>
              <a class="btn btn-outline btn-sm" href="#/import">
                Impor Data
              </a>
              <button
                type="button"
                class="btn btn-sm"
                disabled={busy() || scanBlocked()}
                onClick={rescan}
              >
                {scanLabel()}
              </button>
            </div>
          </div>
          <SkdnPanel
            summary={data().summary}
            periodLabel={data().cycle.period_label}
          />
        </div>
      </div>

      <AgentFlowModal
        open={showFlow()}
        toolCalls={toolCalls()}
        agentRun={agentRun()}
        onClose={() => setShowFlow(false)}
      />
    </>
  );
}
