import { For } from "solid-js";
import type {
  QueueFilter,
  TaskCounts,
} from "@client/features/bidan/shared/types";

export default function VisitsFilterBar(props: {
  query: string;
  onQueryChange: (query: string) => void;
  filter: QueueFilter;
  counts: TaskCounts;
  onFilterChange: (filter: QueueFilter) => void;
}) {
  return (
    <div class="search-filterbar">
      <input
        aria-label="Cari nama anak, nama ibu, atau RT"
        class="search-input"
        type="text"
        placeholder="Cari nama anak, nama ibu, atau RT…"
        value={props.query}
        onInput={(e) => props.onQueryChange(e.currentTarget.value)}
      />
      <div
        class="filter-row"
        role="group"
        aria-label="Saring antrean kunjungan"
      >
        <For
          each={
            [
              ["all", `Semua (${props.counts.total})`],
              ["pending", `Menunggu (${props.counts.pending})`],
              ["approved", `Siap Kirim (${props.counts.approved})`],
              ["postponed", `Ditunda (${props.counts.postponed})`],
              ["sent", `Terkirim (${props.counts.sent})`],
            ] as const
          }
        >
          {([f, label]) => (
            <button
              type="button"
              aria-pressed={props.filter === f}
              class={`pill-btn ${props.filter === f ? "active" : ""}`}
              onClick={() => props.onFilterChange(f)}
            >
              {label}
            </button>
          )}
        </For>
      </div>
    </div>
  );
}
