import { For } from "solid-js";
import { ABSENCE_REASON_LABELS, type AbsenceReasonCode } from "@shared/types";
import { fmtDateOnly, outcomeLabel } from "@client/lib/format";
import { fmtWhen } from "@client/features/kader/task-detail/kaderTaskShared";

export default function RescheduledOutcomeList(props: { outcomes: any[] }) {
  return (
    <div class="small muted" style={{ "margin-top": "10px" }}>
      Hasil kunjungan sebelumnya pada tugas ini:
      <For each={props.outcomes}>
        {(o: any) => (
          <div>
            · {outcomeLabel(o.outcome_code)} ({fmtWhen(o.reported_at)})
            {o.absence_reason
              ? ` — alasan: ${ABSENCE_REASON_LABELS[o.absence_reason as AbsenceReasonCode] ?? o.absence_reason}`
              : ""}
            {o.promised_date ? ` — janji: ${fmtDateOnly(o.promised_date)}` : ""}
            {o.notes ? ` — ${o.notes}` : ""}
          </div>
        )}
      </For>
    </div>
  );
}
