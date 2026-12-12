import { Show } from "solid-js";

interface ModalFooterProps {
  error: string;
  busy: boolean;
  submitting: boolean;
  onClose: () => void;
  onSubmit: () => void;
}

export default function ModalFooter(props: ModalFooterProps) {
  return (
    <>
      <Show when={props.error}>
        <div class="alert alert-err" style={{ "margin-top": "4px" }}>
          <span>{props.error}</span>
        </div>
      </Show>

      <div
        style={{
          display: "flex",
          "justify-content": "flex-end",
          gap: "8px",
          "margin-top": "6px",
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
          disabled={props.busy}
          onClick={() => props.onSubmit()}
        >
          {props.submitting ? "Menyimpan…" : "Simpan Data Ibu & Balita"}
        </button>
      </div>
    </>
  );
}
