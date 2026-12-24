import { createSignal, Show } from "solid-js";
import { bidanApi, type BidanSettings } from "@client/api";
import type { ActFn } from "@client/features/bidan/shared/types";

interface MessageTemplateFormProps {
  initial: string;
  act: ActFn;
  busy: boolean;
  onSaved: (next: BidanSettings) => void;
  code?: string;
  title?: string;
}

// Template baku sudah berawalan "Bu {mother}" — contoh cukup nama depannya.
const SAMPLE_MOTHER = "Aminah";
const SAMPLE_KADER = "Kader Sari";

function renderPreview(template: string): string {
  return template
    .replaceAll("{mother}", SAMPLE_MOTHER)
    .replaceAll("{kader}", SAMPLE_KADER)
    .replaceAll("{child}", "Adit")
    .replaceAll("{date}", "Sabtu, 14 Desember 2026");
}

/** Editor template pengingat ibu yang disetujui bidan (dipakai dispatch & pengingat kader). */
export default function MessageTemplateForm(props: MessageTemplateFormProps) {
  const [text, setText] = createSignal(props.initial);
  const [localError, setLocalError] = createSignal("");

  function save() {
    setLocalError("");
    const t = text();
    if (!t.includes("{mother}") || !t.includes("{kader}")) {
      setLocalError(
        "Pesan harus memuat {mother} (nama ibu) dan {kader} (nama kader).",
      );
      return;
    }
    void props.act(async () => {
      const next = await bidanApi.updateMessageTemplate(t.trim(), props.code);
      props.onSaved(next);
      return next;
    }, "Template pengingat disimpan — pesan berikutnya memakai teks baru.");
  }

  const inputId = `reminder-template-${props.code ?? "REMINDER_PARENT"}`;
  return (
    <div class="panel">
      <h2>{props.title ?? "Template pengingat orang tua"}</h2>
      <div class="field">
        <label for={inputId}>Isi pesan</label>
        <textarea
          id={inputId}
          rows={5}
          value={text()}
          onInput={(e) => setText(e.currentTarget.value)}
        />
      </div>
      <div
        class="msg-item small"
        style={{ "white-space": "pre-wrap", "margin-bottom": "12px" }}
      >
        {renderPreview(text())}
      </div>
      <Show when={localError()}>
        <p class="small" style={{ color: "var(--rose, #b91c1c)" }}>
          {localError()}
        </p>
      </Show>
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
