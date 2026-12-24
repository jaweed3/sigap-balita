import { createSignal, onMount, Show } from "solid-js";
import { api, unwrap, type ImportRunDetail } from "@client/api";
import type {
  CapacityQueue,
  DataVerificationItem,
  EfficiencySummary,
  ScanTriageSummary,
} from "@shared/types";
import { periodLabelHuman } from "@client/lib/format";
import AgentModeIndicator from "@client/components/AgentModeIndicator";
import AgentBriefPanel from "@client/features/bidan/agent-trace/AgentBriefPanel";
import type { ActFn } from "@client/features/bidan/shared/types";
import AgentFlowModal from "@client/features/bidan/agent-trace/AgentFlowModal";
import AgentPlanPanel from "@client/features/bidan/agent-trace/AgentPlanPanel";
import CapacityQueuePanel from "@client/features/bidan/agent-trace/CapacityQueuePanel";
import DataVerificationPanel from "@client/features/bidan/agent-trace/DataVerificationPanel";
import EfficiencyPanel from "@client/features/bidan/agent-trace/EfficiencyPanel";
import FlagBreakdownPanel from "@client/features/bidan/agent-trace/FlagBreakdownPanel";
import ReminderDraftPanel from "@client/features/bidan/agent-trace/ReminderDraftPanel";
import SkdnPanel from "@client/features/bidan/agent-trace/SkdnPanel";
import ToolTracePanel from "@client/features/bidan/agent-trace/ToolTracePanel";
import { planStepStates } from "@client/features/bidan/agent-trace/agentPlan";
import { toToolTraceEntry } from "@client/features/bidan/agent-trace/toolTraceView";
import { useAgentTrace } from "@client/features/bidan/agent-trace/useAgentTrace";

interface AgentTracePageProps {
  data: any;
  busy: boolean;
  act: ActFn;
  onApproveRequest: (task: any) => void;
  onDataChanged: () => void;
}

function scrollToSection(id: string) {
  document.getElementById(id)?.scrollIntoView({
    block: "start",
    behavior: "auto",
  });
}

/**
 * Halaman Pindaian Agen satu alur bidan: indikator mode, rencana agent,
 * jejak tool, antrean sadar kapasitas dan daftar tunggu, verifikasi data,
 * tinjau draf pengingat, dan ringkasan efisiensi berlabel simulasi.
 */
export default function AgentTracePage(props: AgentTracePageProps) {
  const data = () => props.data;
  const busy = () => props.busy;
  const act = props.act;
  const { trace, latestImport, reloadTrace, reloadLatestImport } =
    useAgentTrace();
  const [showFlow, setShowFlow] = createSignal(false);
  const [running, setRunning] = createSignal(false);
  const [highlightStepId, setHighlightStepId] = createSignal<string | null>(
    null,
  );
  const [focusDraftId, setFocusDraftId] = createSignal<string | null>(null);

  onMount(() => {
    void reloadTrace();
    void reloadLatestImport();
  });

  const agentRun = () => trace().agentRun;
  const toolCalls = () => trace().toolCalls;
  const entries = () => toolCalls().map(toToolTraceEntry);
  const importRun = (): ImportRunDetail["importRun"] | null =>
    latestImport()?.importRun ?? null;
  const isConfirmed = () => {
    const s = importRun()?.status;
    return s === "CONFIRMED" || s === "IMPORTED";
  };
  const isBlocked = () => latestImport()?.validation.blocked === true;
  const scanBlocked = () => latestImport() !== undefined && !isConfirmed();

  const confirmedPeriod = (): string | null => {
    const r = importRun();
    return r?.status === "CONFIRMED" || r?.status === "IMPORTED"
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
      return "Belum ada data impor. Unggah data register dulu sebelum agen bisa memindai.";
    const period = periodLabelHuman(r.period_label);
    if (isBlocked())
      return `Data ${period} ditolak utuh dan belum bisa dikonfirmasi. Perbaiki barisnya di Validasi Impor atau unggah ulang file yang benar. Agen berjalan lagi setelah ada impor terkonfirmasi terbaru.`;
    return `Data ${period} belum dikonfirmasi. Agen tidak akan berjalan sampai Bidan menekan Konfirmasi impor.`;
  };

  const planStates = () =>
    planStepStates(
      toolCalls().map((tc) => String(tc.tool_name ?? "")),
      running(),
    );
  const capacityQueue = () =>
    (data().capacity_queue ?? null) as CapacityQueue | null;
  const efficiency = () =>
    (data().efficiency_summary ?? null) as EfficiencySummary | null;
  const triage = () =>
    (data().scan_triage ?? null) as
      | (ScanTriageSummary & { verification_items: DataVerificationItem[] })
      | null;

  async function rescan() {
    setRunning(true);
    try {
      await act(
        async () =>
          unwrap(api.api.agent.run.post({ period: scanPeriod() }) as any),
        "Agen selesai memindai. Antrean kunjungan baru menunggu persetujuan bidan.",
      );
      await reloadTrace();
    } finally {
      setRunning(false);
    }
  }

  function selectPlanStep(stepId: string) {
    setHighlightStepId((current) => (current === stepId ? null : stepId));
    scrollToSection("agent-tool-trace");
  }

  function openDraftFor(taskId: string) {
    setFocusDraftId(taskId);
    scrollToSection("agent-drafts-section");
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

      <div class="agent-demo-flow">
        <AgentModeIndicator
          mode={agentRun()?.mode}
          note={
            agentRun()?.model
              ? `Model pada pindaian terakhir: ${String(agentRun().model)}`
              : undefined
          }
        />

        <AgentPlanPanel
          states={planStates()}
          selectedStepId={highlightStepId()}
          onSelectStep={selectPlanStep}
          running={running()}
          hasTrace={toolCalls().length > 0}
          entries={entries()}
        />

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
                  disabled={busy() || running() || scanBlocked()}
                  onClick={() => void rescan()}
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

        <ToolTracePanel
          id="agent-tool-trace"
          entries={entries()}
          highlightStepId={highlightStepId()}
          onClearHighlight={() => setHighlightStepId(null)}
        />

        <CapacityQueuePanel
          queue={capacityQueue()}
          tasks={data().tasks ?? []}
          busy={busy()}
          onApproveTask={props.onApproveRequest}
          onOpenDraft={openDraftFor}
        />

        <DataVerificationPanel triage={triage()} />

        <div id="agent-drafts-section">
          <ReminderDraftPanel
            id="agent-drafts"
            tasks={data().tasks ?? []}
            onDataChanged={props.onDataChanged}
            focusTaskId={focusDraftId()}
          />
        </div>

        <EfficiencyPanel efficiency={efficiency()} />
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
