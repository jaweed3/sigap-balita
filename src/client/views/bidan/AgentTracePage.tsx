import { createSignal, onMount, Show } from "solid-js";
import { bidanApi, type ImportRunDetail } from "../../api";
import AgentBriefPanel from "./AgentBriefPanel";
import type { ActFn, AgentBrief } from "./types";
import AgentFlowPanel from "./agentTrace/AgentFlowPanel";
import FlagBreakdownPanel from "./agentTrace/FlagBreakdownPanel";
import ImportStatusStrip from "./agentTrace/ImportStatusStrip";
import SkdnPanel from "./agentTrace/SkdnPanel";

interface AgentTracePageProps {
  data: any;
  busy: boolean;
  act: ActFn;
}

/** Halaman Pindaian Agen: ringkasan siklus paling atas, alur berbahasa polos, alasan flag, SKDN. Impor data tinggal di halamannya sendiri. */
export default function AgentTracePage(props: AgentTracePageProps) {
  const data = () => props.data;
  const busy = () => props.busy;
  const act = props.act;
  // Jejak agen dimuat halaman ini sendiri (dulu menumpang /summary).
  const [trace, setTrace] = createSignal<{
    agentRun: any;
    toolCalls: any[];
  }>({ agentRun: null, toolCalls: [] });
  onMount(async () => {
    try {
      const t = await bidanApi.agentTrace();
      setTrace({
        agentRun: t.agentRun ?? null,
        toolCalls: (t.toolCalls ?? []) as any[],
      });
    } catch {
      setTrace({ agentRun: null, toolCalls: [] });
    }
  });
  const agentRun = () => trace().agentRun;
  const toolCalls = () => trace().toolCalls;
  const [showRawTrace, setShowRawTrace] = createSignal(false);
  const [latestImport, setLatestImport] = createSignal<
    ImportRunDetail | null | undefined
  >(undefined);

  const confirmedPeriod = (): string | null => {
    const r = latestImport()?.importRun;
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

  return (
    <>
      <p class="small muted" style={{ "margin-top": 0 }}>
        Agen memindai data impor terakhir, lalu menyusun daftar anak yang perlu
        dikunjungi. Hasilnya selalu menunggu persetujuan Bidan per anak di
        halaman Data Anak Perlu Kunjungan — agen tidak mengirim pesan apa pun
        sendiri.
      </p>

      <ImportStatusStrip onDetail={setLatestImport} />

      <Show when={data().agent_brief}>
        {(brief) => <AgentBriefPanel brief={brief() as AgentBrief} />}
      </Show>

      <AgentFlowPanel
        periodLabel={data().cycle.period_label}
        toolCalls={toolCalls()}
        agentRun={agentRun()}
        busy={busy()}
        act={act}
        scanLabel={scanLabel()}
        scanPeriod={scanPeriod()}
        showRawTrace={showRawTrace()}
        onToggleRawTrace={() => setShowRawTrace(!showRawTrace())}
      />

      <div class="split-2">
        <FlagBreakdownPanel flagBreakdown={data().flag_breakdown ?? []} />

        <SkdnPanel
          periodLabel={data().cycle.period_label}
          summary={data().summary}
        />
      </div>
    </>
  );
}
