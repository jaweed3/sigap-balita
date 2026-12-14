import { createSignal, onMount } from "solid-js";
import { bidanApi } from "../../api";
import type { ActFn } from "./types";
import WaLogPanel from "./WaLogPanel";
import AbsenceReasonsPanel from "./evalPage/AbsenceReasonsPanel";
import AgedTasksPanel from "./evalPage/AgedTasksPanel";
import CyclePanel from "./evalPage/CyclePanel";
import ParentFollowUpPanel from "./evalPage/ParentFollowUpPanel";
import RealizationPanel from "./evalPage/RealizationPanel";
import VisitResultsPanel from "./evalPage/VisitResultsPanel";

interface EvalPageProps {
  data: any;
  evalData: any;
  busy: boolean;
  act: ActFn;
  confirmClose: boolean;
  confirmReset: boolean;
  onConfirmCloseChange: (value: boolean) => void;
  onConfirmResetChange: (value: boolean) => void;
  /** Buka detail tugas dari baris log WA (halaman Perlu Kunjungan). */
  onOpenTask?: (taskId: string) => void;
}

/** Halaman Evaluasi & WA: hasil kunjungan, draf tindak lanjut WA, log WA, dan panel siklus. */
export default function EvalPage(props: EvalPageProps) {
  const data = () => props.data;
  const evalData = () => props.evalData;
  // Log WA dimuat halaman ini sendiri (dulu menumpang /summary).
  const [messagesData, setMessagesData] = createSignal<any[]>([]);
  async function loadMessages() {
    try {
      setMessagesData((await bidanApi.messages()).messages ?? []);
    } catch {
      setMessagesData([]);
    }
  }
  onMount(() => void loadMessages());
  const messages = () => messagesData();
  const busy = () => props.busy;
  const confirmClose = () => props.confirmClose;
  const confirmReset = () => props.confirmReset;
  const act = props.act;
  const [draftFor, setDraftFor] = createSignal<string | null>(null);
  const [draftTexts, setDraftTexts] = createSignal<Record<string, string>>({});

  return (
    <div class="split-2">
      <div>
        <VisitResultsPanel evalData={evalData()} />

        <AgedTasksPanel evalData={evalData()} />

        <AbsenceReasonsPanel evalData={evalData()} />

        <RealizationPanel evalData={evalData()} />

        <ParentFollowUpPanel
          taskOutcomes={evalData()?.task_outcomes ?? []}
          posyanduName={data().posyandu?.name}
          busy={busy()}
          act={act}
          draftFor={draftFor()}
          draftTexts={draftTexts()}
          onToggleDraft={(taskId) =>
            setDraftFor(draftFor() === taskId ? null : taskId)
          }
          onDraftInput={(taskId, value) =>
            setDraftTexts({ ...draftTexts(), [taskId]: value })
          }
          onSent={() => void loadMessages()}
        />

        <WaLogPanel messages={messages()} onOpenTask={props.onOpenTask} />
      </div>

      <aside>
        <CyclePanel
          cycle={data().cycle}
          busy={busy()}
          act={act}
          confirmClose={confirmClose()}
          confirmReset={confirmReset()}
          onConfirmCloseChange={props.onConfirmCloseChange}
          onConfirmResetChange={props.onConfirmResetChange}
        />
      </aside>
    </div>
  );
}
