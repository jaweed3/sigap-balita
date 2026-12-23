import { createSignal, Show } from "solid-js";
import mascotHello from "../../../assets/mascot-hello.webp"; // melambai — menyambut file di dropzone

interface Props {
  detectNote: string;
  onFiles: (files: File[]) => void;
}

/** Dropzone paket file impor (tarik-letakkan atau pemilih): jenis file dikenali otomatis. */
export default function ImportDropzone(props: Props) {
  const [dragOver, setDragOver] = createSignal(false);

  return (
    <div
      class={`impor-dropzone${dragOver() ? " is-drag" : ""}`}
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
    >
      <div class="impor-dropzone-icon" aria-hidden="true">
        <span class="impor-dropzone-cloud">☁</span>
        <span class="impor-dropzone-arrow">↑</span>
      </div>
      <p class="impor-dropzone-title">
        <b>Tarik & letakkan file di sini</b> — atau pilih file
      </p>
      <p class="small muted impor-dropzone-desc">
        Satu file register, atau tiga file sekaligus (CSV/XLSX). Sistem
        mengenali isinya sendiri.
      </p>
      <label class="btn btn-outline btn-sm impor-dropzone-btn">
        Pilih File
        <input
          type="file"
          aria-label="Pilih file impor (satu register, atau tiga file sekaligus)"
          style="position:absolute;width:1px;height:1px;opacity:0;overflow:hidden"
          multiple
          accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheetml"
          onChange={(e) => {
            props.onFiles(Array.from(e.currentTarget.files ?? []));
            e.currentTarget.value = "";
          }}
        />
      </label>
      <img
        class="impor-dropzone-mascot"
        src={mascotHello}
        alt=""
        aria-hidden="true"
      />
      <Show when={props.detectNote}>
        <div class="small muted" role="status" style={{ "margin-top": "8px" }}>
          {props.detectNote}
        </div>
      </Show>
    </div>
  );
}
