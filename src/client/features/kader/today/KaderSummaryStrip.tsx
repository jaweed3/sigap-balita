import type { KaderStatusFilter } from "@client/features/kader/shared/selectors";

interface Props {
  counts: any;
  statusFilter: KaderStatusFilter;
  busy: boolean;
  onStatusFilterChange: (f: KaderStatusFilter) => void;
  onRefresh: () => void;
}

/** Strip ringkasan tugas hari ini — tiap statistik merangkap filter status. */
export default function KaderSummaryStrip(props: Props) {
  return (
    <div class="kader-summary-strip" role="group" aria-label="Ringkasan tugas">
      <button
        type="button"
        class={`kader-stat ${props.statusFilter === "actionable" ? "active" : ""}`}
        onClick={() => props.onStatusFilterChange("actionable")}
      >
        <b class="num">
          {props.counts.counts.todo + props.counts.counts.in_progress}
        </b>
        <span>perlu dikunjungi</span>
      </button>
      <button
        type="button"
        class={`kader-stat ${props.statusFilter === "rescheduled" ? "active" : ""}`}
        onClick={() => props.onStatusFilterChange("rescheduled")}
      >
        <b class="num">{props.counts.counts.rescheduled}</b>
        <span>jadwal ulang</span>
      </button>
      <button
        type="button"
        class={`kader-stat ${props.statusFilter === "overdue" ? "active" : ""}`}
        onClick={() => props.onStatusFilterChange("overdue")}
      >
        <b class="num">{props.counts.counts.overdue}</b>
        <span>lewat janji</span>
      </button>
      <button
        type="button"
        class={`kader-stat ${props.statusFilter === "escalated" ? "active" : ""}`}
        onClick={() => props.onStatusFilterChange("escalated")}
      >
        <b class="num">{props.counts.counts.escalated}</b>
        <span>eskalasi ke bidan</span>
      </button>
      <button
        type="button"
        class={`kader-stat ${props.statusFilter === "done" ? "active" : ""}`}
        onClick={() => props.onStatusFilterChange("done")}
      >
        <b class="num">{props.counts.counts.done}</b>
        <span>selesai</span>
      </button>
      <button
        type="button"
        class="btn btn-outline btn-sm kader-refresh"
        disabled={props.busy}
        onClick={props.onRefresh}
      >
        Segarkan
      </button>
    </div>
  );
}
