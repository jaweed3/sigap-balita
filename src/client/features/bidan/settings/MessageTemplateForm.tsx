import { createSignal, Show } from "solid-js";
import { bidanApi, type BidanSettings } from "@client/api";
import type { ActFn } from "@client/features/bidan/shared/types";
import FieldError, { RequiredMark } from "@client/components/FieldError";
import {
  describedBy,
  focusFirstError,
  isDirtySnapshot,
  snapshotOf,
} from "@client/lib/formValidation";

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
  const [savedSnapshot, setSavedSnapshot] = createSignal(
    snapshotOf({ text: props.initial }),
  );
  const dirty = () => isDirtySnapshot(savedSnapshot(), { text: text() });

  function save() {
    setLocalError("");
    const t = text();
    if (!t.trim()) {
      setLocalError("Isi pesan wajib diisi.");
      focusFirstError({ [inputId]: "x" }, [inputId]);
      return;
    }
    if (!t.includes("{mother}") || !t.includes("{kader}")) {
      setLocalError(
        "Pesan harus memuat {mother} (nama ibu) dan {kader} (nama kader).",
      );
      focusFirstError({ [inputId]: "x" }, [inputId]);
      return;
    }
    void props.act(async () => {
      const next = await bidanApi.updateMessageTemplate(t.trim(), props.code);
      setSavedSnapshot(snapshotOf({ text: text() }));
      props.onSaved(next);
      return next;
    }, "Template pengingat disimpan — pesan berikutnya memakai teks baru.");
  }

  const inputId = `reminder-template-${props.code ?? "REMINDER_PARENT"}`;
  return (
    <form
      class="panel"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <h2>{props.title ?? "Template pengingat orang tua"}</h2>
      <div class="field">
        <label for={inputId}>
          Isi pesan
          <RequiredMark />
        </label>
        <textarea
          id={inputId}
          rows={5}
          required
          aria-invalid={localError() ? "true" : undefined}
          aria-describedby={describedBy(inputId, localError() || undefined)}
          value={text()}
          onInput={(e) => {
            setText(e.currentTarget.value);
            if (localError()) setLocalError("");
          }}
        />
        <FieldError id={inputId} error={localError() || undefined} />
      </div>
      <div
        class="msg-item small"
        style={{ "white-space": "pre-wrap", "margin-bottom": "12px" }}
      >
        {renderPreview(text())}
      </div>
      <div class="form-actions">
        <button
          type="submit"
          class="btn btn-sm"
          disabled={props.busy || !dirty()}
        >
          Simpan template
        </button>
        <Show when={dirty()}>
          <span class="dirty-indicator" role="status">
            Ada perubahan belum disimpan
          </span>
        </Show>
      </div>
    </form>
  );
}
