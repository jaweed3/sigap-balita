import { For } from "solid-js";
import { FIELD_LABELS } from "@client/features/bidan/import/validationTables";

interface Props {
  draft: Record<string, string>;
  colspan: number;
  onFieldChange: (key: string, value: string) => void;
  onSave: () => void;
  onCancel: () => void;
}

/** Baris formulir koreksi nilai satu baris impor yang ditolak. */
export default function ValidationRowEditor(props: Props) {
  return (
    <tr>
      <td colspan={props.colspan}>
        <div class="small muted" style={{ "margin-bottom": "8px" }}>
          Perbaiki nilai baris ini lalu simpan — sistem memeriksa ulang sebelum
          masuk data.
        </div>
        <div class="add-form-grid">
          <For each={Object.entries(props.draft)}>
            {([key, value]) => (
              <div class="field">
                <label>{FIELD_LABELS[key] ?? key}</label>
                <input
                  class="add-input"
                  value={value}
                  onInput={(e) =>
                    props.onFieldChange(key, e.currentTarget.value)
                  }
                />
              </div>
            )}
          </For>
        </div>
        <div
          style={{
            display: "flex",
            gap: "8px",
            "margin-top": "10px",
          }}
        >
          <button type="button" class="btn btn-sm" onClick={props.onSave}>
            Simpan perbaikan
          </button>
          <button
            type="button"
            class="btn btn-outline btn-sm"
            onClick={props.onCancel}
          >
            Batal
          </button>
        </div>
      </td>
    </tr>
  );
}
