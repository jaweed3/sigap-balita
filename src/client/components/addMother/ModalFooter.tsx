import { Show } from "solid-js";
import Alert from "../Alert";

interface ModalFooterProps {
  error: string;
  busy: boolean;
  submitting: boolean;
  onClose: () => void;
}

export default function ModalFooter(props: ModalFooterProps) {
  return (
    <>
      <Show when={props.error}>
        <Alert style={{ "margin-top": "4px" }}>
          <span>{props.error}</span>
        </Alert>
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
        <button type="submit" class="btn btn-sm" disabled={props.busy}>
          {props.submitting ? "Menyimpan…" : "Simpan Data Ibu & Balita"}
        </button>
      </div>
    </>
  );
}
