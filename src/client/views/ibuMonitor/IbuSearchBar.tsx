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
        class="search-input"
        type="text"
        placeholder="Cari nama anak, nama ibu, atau RT…"
        value={props.query}
        onInput={(e) => props.onQueryChange(e.currentTarget.value)}
      />
      <div class="filter-row">
        <button
          class={`pill-btn ${props.statusFilter === "all" ? "active" : ""}`}
          onClick={() => props.onStatusFilterChange("all")}
        >
          Semua
        </button>
        <button
          class={`pill-btn ${props.statusFilter === "attention" ? "active" : ""}`}
          onClick={() => props.onStatusFilterChange("attention")}
        >
          Perlu Perhatian ({props.totals.attention})
        </button>
        <button
          class={`pill-btn ${props.statusFilter === "ok" ? "active" : ""}`}
          onClick={() => props.onStatusFilterChange("ok")}
        >
          Terpantau ({props.totals.ok})
        </button>
      </div>
      <button type="button" class="btn btn-sm" onClick={props.onAdd}>
        + Tambah Data Ibu
      </button>
    </div>
  );
}
