import { createSignal, Show } from "solid-js";

interface Props {
  detectNote: string;
  onFiles: (files: File[]) => void;
}

/** Dropzone paket file impor (tarik-letakkan atau pemilih): jenis file dikenali otomatis. */
export default function ImportDropzone(props: Props) {
  const [dragOver, setDragOver] = createSignal(false);

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        const dropped = e.dataTransfer?.files;
        if (dropped) props.onFiles(Array.from(dropped));
      }}
      style={{
        border: `2px dashed ${dragOver() ? "var(--emerald)" : "var(--line)"}`,
        "border-radius": "12px",
        padding: "18px",
        "text-align": "center",
        "margin-bottom": "14px",
        background: dragOver() ? "var(--emerald-soft)" : "transparent",
      }}
    >
      <div class="small">
        <b>Tarik &amp; letakkan file di sini</b> — satu file register, atau tiga
        file sekaligus (CSV/XLSX). Sistem mengenali isinya sendiri.
      </div>
      <label
        class="btn btn-outline btn-sm"
        style={{ "margin-top": "8px", cursor: "pointer" }}
      >
        Pilih file…
        <input
          type="file"
          style="position:absolute;width:1px;height:1px;opacity:0;overflow:hidden"
          multiple
          accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheetml"
          onChange={(e) => {
            props.onFiles(Array.from(e.currentTarget.files ?? []));
            e.currentTarget.value = "";
          }}
        />
      </label>
      <Show when={props.detectNote}>
        <div class="small muted" style={{ "margin-top": "8px" }}>
          {props.detectNote}
        </div>
      </Show>
    </div>
  );
}
