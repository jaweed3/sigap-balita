import { Show, type JSX } from "solid-js";

interface FileSlotProps {
  label: string;
  fileName?: string;
  onRemove: () => void;
  children?: JSX.Element;
}

/**
 * Status satu jenis file impor. Pemilih file hanya ada di dropzone di atas
 * (satu jalur, UNIDA-508); slot ini hanya menunjukkan yang sudah terpilih
 * dan memberi jalan membatalkannya.
 */
function FileSlot(props: FileSlotProps) {
  return (
    <div class="field">
      <span class="small" style={{ "font-weight": 600 }}>
        {props.label}
      </span>
      <div
        style={{
          display: "flex",
          gap: "8px",
          "align-items": "center",
          "margin-top": "6px",
          "flex-wrap": "wrap",
        }}
      >
        <span class="small muted" role="status">
          {props.fileName ?? "belum dipilih — pilih lewat kotak di atas"}
        </span>
        <Show when={props.fileName}>
          <button
            type="button"
            class="btn btn-outline btn-sm"
            aria-label={`Hapus file ${props.fileName}`}
            onClick={() => props.onRemove()}
          >
            Hapus file
          </button>
        </Show>
      </div>
      {props.children}
    </div>
  );
}

interface Props {
  mode: "register" | "triple";
  registerFile: File | null;
  childrenFile: File | null;
  measurementsFile: File | null;
  immunizationsFile: File | null;
  onModeChange: (mode: "register" | "triple") => void;
  onRegisterRemove: () => void;
  onChildrenRemove: () => void;
  onMeasurementsRemove: () => void;
  onImmunizationsRemove: () => void;
}

/** Pilihan mode impor dan status file per jenis. */
export default function ImportFileSlots(props: Props) {
  return (
    <>
      <div
        role="group"
        aria-label="Jenis paket file impor"
        style={{ display: "flex", gap: "8px", "margin-bottom": "14px" }}
      >
        <button
          type="button"
          aria-pressed={props.mode === "register"}
          class={
            props.mode === "register" ? "btn btn-sm" : "btn btn-outline btn-sm"
          }
          onClick={() => props.onModeChange("register")}
        >
          1 file register
        </button>
        <button
          type="button"
          aria-pressed={props.mode === "triple"}
          class={
            props.mode === "triple" ? "btn btn-sm" : "btn btn-outline btn-sm"
          }
          onClick={() => props.onModeChange("triple")}
        >
          3 file terpisah
        </button>
      </div>

      <Show when={props.mode === "register"}>
        <FileSlot
          label="File register lengkap — satu CSV/XLSX"
          fileName={props.registerFile?.name}
          onRemove={props.onRegisterRemove}
        >
          <div class="small muted" style={{ "margin-top": "4px" }}>
            Satu baris per anak. Kolom <span class="num">bb_2026_01</span> dst
            diisi bila anak ditimbang bulan itu; isi{" "}
            <span class="num">BGM</span> di kolom <span class="num">ket_…</span>{" "}
            bila di bawah garis merah.
          </div>
          <a
            class="btn btn-outline btn-sm"
            href="/template-register.csv"
            download="template-register.csv"
            style={{ "margin-top": "8px" }}
          >
            Unduh template register
          </a>
        </FileSlot>
      </Show>

      <Show when={props.mode === "triple"}>
        <FileSlot
          label="Anak — children.csv/.xlsx"
          fileName={props.childrenFile?.name}
          onRemove={props.onChildrenRemove}
        />
        <FileSlot
          label="Penimbangan — measurements.csv/.xlsx"
          fileName={props.measurementsFile?.name}
          onRemove={props.onMeasurementsRemove}
        />
        <FileSlot
          label="Imunisasi — immunizations.csv/.xlsx"
          fileName={props.immunizationsFile?.name}
          onRemove={props.onImmunizationsRemove}
        />
      </Show>
    </>
  );
}
