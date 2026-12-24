interface Props {
  query: string;
  statusFilter: "all" | "attention" | "ok";
  totals: { attention: number; ok: number };
  onQueryChange: (q: string) => void;
  onStatusFilterChange: (f: "all" | "attention" | "ok") => void;
  onAdd: () => void;
}

/** Bilah pencarian & filter status daftar ibu & balita. */
export default function IbuSearchBar(props: Props) {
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
        aria-label="Saring daftar ibu dan balita"
      >
        <button
          aria-pressed={props.statusFilter === "all"}
          class={`pill-btn ${props.statusFilter === "all" ? "active" : ""}`}
          onClick={() => props.onStatusFilterChange("all")}
        >
          Semua
        </button>
        <button
          aria-pressed={props.statusFilter === "attention"}
          class={`pill-btn ${props.statusFilter === "attention" ? "active" : ""}`}
          onClick={() => props.onStatusFilterChange("attention")}
        >
          Perlu Perhatian ({props.totals.attention})
        </button>
        <button
          aria-pressed={props.statusFilter === "ok"}
          class={`pill-btn ${props.statusFilter === "ok" ? "active" : ""}`}
          onClick={() => props.onStatusFilterChange("ok")}
        >
          Terpantau ({props.totals.ok})
        </button>
      </div>
      <a class="btn btn-outline btn-sm" href="#/import">
        Impor data register
      </a>
      <button type="button" class="btn btn-sm" onClick={props.onAdd}>
        + Tambah Data Ibu
      </button>
    </div>
  );
}
