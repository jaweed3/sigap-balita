import { Show, type JSX } from "solid-js";

interface FileSlotProps {
  id: string;
  label: string;
  fileName?: string;
  onPick: (file: File | null) => void;
  children?: JSX.Element;
}

/** Satu slot pemilih file impor (label + tombol pilih + nama file terpilih). */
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
        }}
      >
        <label class="btn btn-outline btn-sm" style={{ cursor: "pointer" }}>
          Pilih file
          <input
            id={props.id}
            type="file"
            style="position:absolute;width:1px;height:1px;opacity:0;overflow:hidden"
            accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheetml"
            onChange={(e) => props.onPick(e.currentTarget.files?.[0] ?? null)}
          />
        </label>
        <span class="small muted">{props.fileName ?? "belum dipilih"}</span>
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
  onRegisterPick: (file: File | null) => void;
  onChildrenPick: (file: File | null) => void;
  onMeasurementsPick: (file: File | null) => void;
  onImmunizationsPick: (file: File | null) => void;
}

/** Pilihan mode impor dan slot file per jenis. */
export default function ImportFileSlots(props: Props) {
  return (
    <>
      <div style={{ display: "flex", gap: "8px", "margin-bottom": "14px" }}>
        <button
          type="button"
          class={
            props.mode === "register" ? "btn btn-sm" : "btn btn-outline btn-sm"
          }
          onClick={() => props.onModeChange("register")}
        >
          1 file register
        </button>
        <button
          type="button"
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
          id="import-register"
          label="File register lengkap — satu CSV/XLSX"
          fileName={props.registerFile?.name}
          onPick={props.onRegisterPick}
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
          id="import-children"
          label="Anak — children.csv/.xlsx"
          fileName={props.childrenFile?.name}
          onPick={props.onChildrenPick}
        />
        <FileSlot
          id="import-measurements"
          label="Penimbangan — measurements.csv/.xlsx"
          fileName={props.measurementsFile?.name}
          onPick={props.onMeasurementsPick}
        />
        <FileSlot
          id="import-immunizations"
          label="Imunisasi — immunizations.csv/.xlsx"
          fileName={props.immunizationsFile?.name}
          onPick={props.onImmunizationsPick}
        />
      </Show>
    </>
  );
}
