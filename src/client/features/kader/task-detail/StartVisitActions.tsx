import { Show } from "solid-js";

export default function StartVisitActions(props: {
  canStart: boolean;
  showOutcomeForm: boolean;
  busy: boolean;
  isRescheduled: boolean;
  onStartVisit: () => void;
  onShowOutcomeForm: () => void;
}) {
  return (
    <Show when={props.canStart && !props.showOutcomeForm}>
      <button
        class="btn btn-lg"
        disabled={props.busy}
        onClick={props.onStartVisit}
      >
        {props.busy
          ? "Memulai…"
          : props.isRescheduled
            ? "Mulai Kunjungan Ulang"
            : "Mulai Kunjungan"}
      </button>
      <button
        type="button"
        class="btn btn-outline btn-sm"
        style={{ width: "100%", "margin-top": "10px" }}
        onClick={props.onShowOutcomeForm}
      >
        Langsung catat hasil
      </button>
    </Show>
  );
}
