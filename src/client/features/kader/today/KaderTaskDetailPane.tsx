import { Show } from "solid-js";
import type { AbsenceReasonCode, OutcomeCode } from "@shared/types";
import KaderTaskDetail from "@client/features/kader/task-detail/KaderTaskDetail";

interface Props {
  mobilePane: "list" | "detail";
  selectedTask: any | null;
  brief: any | null;
  briefLoading: boolean;
  busy: boolean;
  showOutcomeForm: boolean;
  outcome: OutcomeCode;
  notes: string;
  absenceReason: AbsenceReasonCode | "";
  promisedDate: string;
  dangerConfirmed: boolean;
  onBackToList: () => void;
  onStartVisit: () => void;
  onShowOutcomeForm: () => void;
  onOutcomeChange: (code: OutcomeCode) => void;
  onNotesChange: (notes: string) => void;
  onAbsenceReasonChange: (code: AbsenceReasonCode | "") => void;
  onPromisedDateChange: (date: string) => void;
  onSaveOutcome: (weightKg?: number) => void;
  onSaveMotherPhone: (phone: string) => void;
  onSendParentMessage: (kind: "reminder" | "followup") => void;
}

/** Panel detail tugas terpilih di grid kader. */
export default function KaderTaskDetailPane(props: Props) {
  return (
    <section
      class={props.mobilePane === "list" ? "kader-pane-hidden-mobile" : ""}
    >
      <Show
        when={props.selectedTask}
        fallback={
          <div class="panel empty-state">
            <div class="muted">
              Pilih tugas di daftar untuk melihat brief kunjungan.
            </div>
          </div>
        }
      >
        {(t) => (
          <KaderTaskDetail
            task={t()}
            brief={props.brief}
            loadingBrief={props.briefLoading}
            busy={props.busy}
            showOutcomeForm={props.showOutcomeForm}
            outcome={props.outcome}
            notes={props.notes}
            absenceReason={props.absenceReason}
            promisedDate={props.promisedDate}
            dangerConfirmed={props.dangerConfirmed}
            onBack={props.onBackToList}
            onStartVisit={props.onStartVisit}
            onShowOutcomeForm={props.onShowOutcomeForm}
            onOutcomeChange={props.onOutcomeChange}
            onNotesChange={props.onNotesChange}
            onAbsenceReasonChange={props.onAbsenceReasonChange}
            onPromisedDateChange={props.onPromisedDateChange}
            onSaveOutcome={props.onSaveOutcome}
            onSaveMotherPhone={props.onSaveMotherPhone}
            onSendParentMessage={props.onSendParentMessage}
          />
        )}
      </Show>
    </section>
  );
}
