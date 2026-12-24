import { Show } from "solid-js";

interface VaccineToolbarProps {
  query: string;
  onQueryChange: (value: string) => void;
  paginationTotal: number;
  totalsAll: number;
  totalsWithMissed: number;
  totalsIncomplete: number;
  pendingCount: number;
  filter: "all" | "missed" | "incomplete";
  onFilterChange: (filter: "all" | "missed" | "incomplete") => void;
  onlyPending: boolean;
  onToggleOnlyPending: () => void;
  onToggleAddForm: () => void;
  onToggleCatalogEditor: () => void;
  catalogCustom: boolean;
}

/** Toolbar pencarian + baris filter status + tombol aksi vaksin. */
export default function VaccineToolbar(props: VaccineToolbarProps) {
  const query = () => props.query;
  const filter = () => props.filter;
  const onlyPending = () => props.onlyPending;

  return (
    <>
      <div class="toolbar">
        <input
          class="search-input"
          type="text"
          placeholder="Cari nama anak, nama ibu, atau RT…"
          value={query()}
          onInput={(e) => props.onQueryChange(e.currentTarget.value)}
        />
        <span class="small muted" style={{ "font-weight": 600 }}>
          Klik chip vaksin untuk mengubah status ·{" "}
          <span class="num">
            {props.paginationTotal} dari {props.totalsAll} balita
          </span>
        </span>
      </div>

      {/* Atas: pure search (di toolbar) + filter ini. Pagination hanya di bawah. */}
      <div class="filter-row">
        <button
          class={`pill-btn ${filter() === "all" ? "active" : ""}`}
          onClick={() => props.onFilterChange("all")}
        >
          Semua ({props.totalsAll})
        </button>
        <button
          class={`pill-btn ${filter() === "missed" ? "active" : ""}`}
          onClick={() => props.onFilterChange("missed")}
        >
          Ada terlewat ({props.totalsWithMissed})
        </button>
        <button
          class={`pill-btn ${filter() === "incomplete" ? "active" : ""}`}
          onClick={() => props.onFilterChange("incomplete")}
        >
          Belum lengkap ({props.totalsIncomplete})
        </button>
        <button
          class={`pill-btn ${onlyPending() ? "active" : ""}`}
          aria-pressed={onlyPending()}
          title="Sembunyikan vaksin yang sudah diberikan agar kartu tidak sesak"
          onClick={() => props.onToggleOnlyPending()}
        >
          Hanya yang belum ({props.pendingCount})
        </button>
      </div>

      <div class="vax-actions-row">
        <button
          type="button"
          class="btn btn-sm"
          onClick={() => props.onToggleAddForm()}
        >
          + Catat vaksin baru
        </button>
        <button
          type="button"
          class="btn btn-outline btn-sm"
          onClick={() => props.onToggleCatalogEditor()}
        >
          Atur jenis vaksin
        </button>
        <Show when={props.catalogCustom}>
          <span
            class="chip chip-teal"
            title="Daftar jenis vaksin diatur khusus posyandu ini"
          >
            Daftar vaksin kustom
          </span>
        </Show>
      </div>
    </>
  );
}
