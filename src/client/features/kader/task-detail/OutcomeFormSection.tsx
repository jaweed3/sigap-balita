import { Show } from "solid-js";
import type { AbsenceReasonCode, OutcomeCode } from "@shared/types";
import KaderOutcomeForm from "@client/features/kader/task-detail/KaderOutcomeForm";

export default function OutcomeFormSection(props: {
  isRescheduled: boolean;
  hasOutcomes: boolean;
  busy: boolean;
  outcome: OutcomeCode;
  notes: string;
  absenceReason?: AbsenceReasonCode | "";
  promisedDate?: string;
  dangerConfirmed?: boolean;
  onOutcomeChange: (code: OutcomeCode) => void;
  onNotesChange: (notes: string) => void;
  onAbsenceReasonChange?: (code: AbsenceReasonCode | "") => void;
  onPromisedDateChange?: (date: string) => void;
  onSaveOutcome: (weightKg?: number) => void;
}) {
  return (
    <>
      <Show when={props.isRescheduled && props.hasOutcomes}>
        <div class="small muted" style={{ "margin-bottom": "10px" }}>
          Mencatat hasil kunjungan ulang — hasil sebelumnya tetap tersimpan di
          riwayat tugas ini.
        </div>
      </Show>
      <KaderOutcomeForm
        busy={props.busy}
        outcome={props.outcome}
        notes={props.notes}
        absenceReason={props.absenceReason}
        promisedDate={props.promisedDate}
        dangerConfirmed={props.dangerConfirmed}
        onOutcomeChange={props.onOutcomeChange}
        onNotesChange={props.onNotesChange}
        onAbsenceReasonChange={props.onAbsenceReasonChange}
        onPromisedDateChange={props.onPromisedDateChange}
        onSave={props.onSaveOutcome}
      />
    </>
  );
}
