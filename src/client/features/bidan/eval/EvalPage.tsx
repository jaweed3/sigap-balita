import { createSignal, onMount } from "solid-js";
import { bidanApi } from "@client/api";
import { IconChevron, IconNoteSearch } from "@client/components/Icons";
import type { ActFn } from "@client/features/bidan/shared/types";
import AbsenceReasonsPanel from "@client/features/bidan/eval/AbsenceReasonsPanel";
import AgedTasksPanel from "@client/features/bidan/eval/AgedTasksPanel";
import CyclePanel from "@client/features/bidan/eval/CyclePanel";
import ParentFollowUpPanel from "@client/features/bidan/eval/ParentFollowUpPanel";
import RealizationPanel from "@client/features/bidan/eval/RealizationPanel";
import VisitResultsPanel from "@client/features/bidan/eval/VisitResultsPanel";
import WaLogModal from "@client/features/bidan/eval/WaLogModal";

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
  isDemo?: boolean;
}

/**
 * Halaman Evaluasi & WA: hero hasil kunjungan, seksi-seksi accordion
 * (tertutup default), baris Komunikasi WhatsApp yang membuka popup
 * log WA, dan kartu Siklus di kanan.
 */
export default function EvalPage(props: EvalPageProps) {
  const data = () => props.data;
  const evalData = () => props.evalData;
  // Log WA dimuat halaman ini sendiri (dulu menumpang /summary).
  const [messagesData, setMessagesData] = createSignal<any[]>([]);
  // Popup log WA hanya dibuka dari baris WA di halaman ini.
  const [showWa, setShowWa] = createSignal(false);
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
    <>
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

          <div class="panel eval-accordion">
            <button
              type="button"
              id="wa-open-trigger"
              class="eval-accordion-head"
              aria-haspopup="dialog"
              onClick={() => setShowWa(true)}
            >
              <span class="eval-accordion-icon" aria-hidden="true">
                <IconNoteSearch size={20} />
              </span>
              <span class="eval-accordion-texts">
                <strong>Komunikasi WhatsApp</strong>
                <span class="small muted">
                  Pesan yang terkirim dan balasan ibu. Lihat yang perlu
                  perhatian dulu, isi pesan dibuka bila ingin memeriksa.
                </span>
              </span>
              <span class="eval-accordion-chev" aria-hidden="true">
                <IconChevron right />
              </span>
            </button>
          </div>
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
            isDemo={props.isDemo}
            tasks={data().tasks ?? []}
          />
        </aside>
      </div>

      <WaLogModal
        open={showWa()}
        messages={messages()}
        onOpenTask={props.onOpenTask}
        onReload={() => void loadMessages()}
        onClose={() => setShowWa(false)}
      />
    </>
  );
}
