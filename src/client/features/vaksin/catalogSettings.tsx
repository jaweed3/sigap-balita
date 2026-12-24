import { createSignal, For } from "solid-js";
import FieldError, { RequiredMark } from "../../components/FieldError";
import { describedBy, focusFirstError } from "../../lib/formValidation";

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
  const [antigenError, setAntigenError] = createSignal("");

  function addDraft() {
    if (!newAntigen().trim()) {
      setAntigenError("Nama jenis vaksin wajib diisi.");
      focusFirstError({ "vax-new-antigen": "x" }, ["vax-new-antigen"]);
      return;
    }
    setAntigenError("");
    props.onAddDraft();
  }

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
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          addDraft();
        }}
      >
        <div class="field">
          <label for="vax-new-antigen">
            Nama jenis vaksin baru
            <RequiredMark />
          </label>
          <div class="postpone-row">
            <input
              id="vax-new-antigen"
              type="text"
              required
              aria-invalid={antigenError() ? "true" : undefined}
              aria-describedby={describedBy(
                "vax-new-antigen",
                antigenError() || undefined,
              )}
              placeholder="Nama jenis vaksin baru, contoh: JE 1"
              value={newAntigen()}
              onInput={(e) => {
                props.onNewAntigenChange(e.currentTarget.value);
                if (antigenError()) setAntigenError("");
              }}
            />
            <button type="submit" class="btn btn-outline btn-sm">
              + Tambah jenis
            </button>
          </div>
          <FieldError
            id="vax-new-antigen"
            error={antigenError() || undefined}
          />
        </div>
      </form>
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
