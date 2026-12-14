import { createSignal, onMount, Show } from "solid-js";
import { api, bidanApi, unwrap, type ImportRunDetail } from "../../api";
import { periodLabelHuman } from "../../lib/format";
import AgentBriefPanel from "./AgentBriefPanel";
import type { ActFn } from "./types";
import AgentFlowModal from "./agentTrace/AgentFlowModal";
import FlagBreakdownPanel from "./agentTrace/FlagBreakdownPanel";
import SkdnPanel from "./agentTrace/SkdnPanel";

interface AgentTracePageProps {
  data: any;
  busy: boolean;
  act: ActFn;
}

/**
 * Halaman Pindaian Agen: baris status data (satu kalimat), satu panel
 * hasil, lalu breakdown alasan + SKDN ringkas. Cara kerja agen adalah
 * popup atas permintaan; raw trace teknis tidak tampil di UI bidan
 * (tersimpan sebagai data audit di server). Impor data tetap di
 * halamannya sendiri — tautan hanya muncul bila status memblokir.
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
    if (isConfirmed())
      return `Data ${period} sudah dikonfirmasi dan siap dipindai.`;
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
      <Show when={latestImport() !== undefined}>
        <p class="agent-status-line">
          {statusText()}{" "}
          <Show when={importRun() && !isConfirmed()}>
            <a class="agent-status-link" href="#/import">
              Ke Impor Data
            </a>
          </Show>
        </p>
      </Show>

      <AgentBriefPanel
        brief={data().agent_brief}
        scanLabel={scanLabel()}
        scanDisabled={scanBlocked()}
        busy={busy()}
        onRescan={rescan}
        onShowFlow={() => setShowFlow(true)}
      />

      <AgentFlowModal
        open={showFlow()}
        toolCalls={toolCalls()}
        agentRun={agentRun()}
        onClose={() => setShowFlow(false)}
      />

      <div class="split-2">
        <FlagBreakdownPanel flagBreakdown={data().flag_breakdown ?? []} />

        <SkdnPanel summary={data().summary} />
      </div>
    </>
  );
}
