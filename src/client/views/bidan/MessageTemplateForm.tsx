import { createSignal } from "solid-js";
import { bidanApi, type BidanSettings } from "../../api";
import type { ActFn } from "./types";

interface MessageTemplateFormProps {
  initial: string;
  act: ActFn;
  busy: boolean;
  onSaved: (next: BidanSettings) => void;
}

/** Editor template pengingat ibu yang disetujui bidan (dipakai dispatch & pengingat kader). */
export default function MessageTemplateForm(props: MessageTemplateFormProps) {
  const [text, setText] = createSignal(props.initial);

  function save() {
    void props.act(async () => {
      const next = await bidanApi.updateMessageTemplate(text().trim());
      props.onSaved(next);
      return next;
    }, "Template pengingat disimpan — pesan berikutnya memakai teks baru.");
  }

  return (
    <div class="panel">
      <h2>Template pengingat orang tua</h2>
      <p class="small muted" style={{ margin: "0 0 10px" }}>
        Terkirim saat tugas di-dispatch dan saat kader mengirim pengingat.{" "}
        <span class="num">{"{mother}"}</span> diganti nama ibu dan{" "}
        <span class="num">{"{kader}"}</span> nama kader — keduanya wajib ada.
      </p>
      <div class="field">
        <label for="reminder-template">Isi pesan</label>
        <textarea
          id="reminder-template"
          rows={5}
          value={text()}
          onInput={(e) => setText(e.currentTarget.value)}
        />
      </div>
      <button
        type="button"
        class="btn btn-sm"
        disabled={props.busy}
        onClick={save}
      >
        Simpan template
      </button>
    </div>
  );
}
