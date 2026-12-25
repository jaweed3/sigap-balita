import { For } from "solid-js";
import type { KaderStatusFilter } from "@client/features/kader/shared/selectors";

const statusChips: Array<{ id: KaderStatusFilter; label: string }> = [
  { id: "all", label: "Semua" },
  { id: "actionable", label: "Belum / Berjalan" },
  { id: "rescheduled", label: "Jadwal ulang" },
  { id: "overdue", label: "Lewat janji" },
  { id: "escalated", label: "Eskalasi ke bidan" },
  { id: "done", label: "Selesai" },
];

interface Props {
  query: string;
  rtFilter: string;
  rtOptions: string[];
  statusFilter: KaderStatusFilter;
  onQueryChange: (q: string) => void;
  onRtFilterChange: (rt: string) => void;
  onStatusFilterChange: (f: KaderStatusFilter) => void;
}

/** Toolbar daftar tugas: pencarian, filter RT, dan chip status. */
export default function KaderTaskToolbar(props: Props) {
  return (
    <div class="kader-toolbar">
      <input
        type="search"
        placeholder="Cari nama ibu / anak / RT…"
        value={props.query}
        onInput={(e) => props.onQueryChange(e.currentTarget.value)}
        aria-label="Cari tugas"
      />
      <select
        value={props.rtFilter}
        onChange={(e) => props.onRtFilterChange(e.currentTarget.value)}
        aria-label="Filter RT"
      >
        <option value="ALL">Semua RT</option>
        <For each={props.rtOptions}>
          {(r) => <option value={r}>{r}</option>}
        </For>
      </select>
      <div class="kader-filter-chips" role="group" aria-label="Filter status">
        <For each={statusChips}>
          {(c) => (
            <button
              type="button"
              class={`chip kader-filter-chip ${props.statusFilter === c.id ? "chip-teal" : "chip-grey"}`}
              aria-pressed={props.statusFilter === c.id}
              onClick={() => props.onStatusFilterChange(c.id)}
            >
              {c.label}
            </button>
          )}
        </For>
      </div>
    </div>
  );
}
