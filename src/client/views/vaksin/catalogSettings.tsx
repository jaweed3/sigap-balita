import { For } from "solid-js";

interface CatalogSettingsProps {
  catalogDraft: string[];
  onCatalogDraftChange: (value: string[]) => void;
  newAntigen: string;
  onNewAntigenChange: (value: string) => void;
  busyCatalog: boolean;
  onAddDraft: () => void;
  onSaveCatalog: () => void;
  onClose: () => void;
}

/** Pengaturan daftar jenis vaksin posyandu (katalog antigen kustom). */
export default function CatalogSettings(props: CatalogSettingsProps) {
  const catalogDraft = () => props.catalogDraft;
  const newAntigen = () => props.newAntigen;
  const busyCatalog = () => props.busyCatalog;

  return (
    <div class="panel vax-record-panel">
      <strong class="small">Jenis vaksin posyandu ini</strong>
      <span class="small muted">
        {" "}
        — daftar ini yang dipakai untuk mencatat vaksin baru. Hapus jenis yang
        tidak dilayani di sini; catatan lama anak tidak ikut terhapus.
      </span>
      <div class="vax-catalog-chips">
        <For each={catalogDraft()}>
          {(a) => (
            <button
              type="button"
              class="pill-btn"
              title={`Hapus ${a} dari daftar`}
              onClick={() =>
                props.onCatalogDraftChange(
                  catalogDraft().filter((x) => x !== a),
                )
              }
            >
              {a} ×
            </button>
          )}
        </For>
      </div>
      <div class="postpone-row">
        <input
          type="text"
          placeholder="Nama jenis vaksin baru, contoh: JE 1"
          value={newAntigen()}
          onInput={(e) => props.onNewAntigenChange(e.currentTarget.value)}
        />
        <button
          type="button"
          class="btn btn-outline btn-sm"
          onClick={() => props.onAddDraft()}
        >
          + Tambah jenis
        </button>
      </div>
      <div
        style={{
          display: "flex",
          "justify-content": "flex-end",
          gap: "8px",
          "margin-top": "10px",
        }}
      >
        <button
          type="button"
          class="btn btn-outline btn-sm"
          onClick={() => props.onClose()}
        >
          Batal
        </button>
        <button
          type="button"
          class="btn btn-sm"
          disabled={busyCatalog() || catalogDraft().length === 0}
          onClick={() => props.onSaveCatalog()}
        >
          {busyCatalog() ? "Menyimpan…" : "Simpan daftar vaksin"}
        </button>
      </div>
    </div>
  );
}
