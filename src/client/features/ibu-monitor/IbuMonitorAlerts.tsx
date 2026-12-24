import { Show } from "solid-js";
import ErrorPage from "@client/components/ErrorPage";
import mascotSad from "@client/assets/mascot-sad.webp";

interface Props {
  err: string;
  hasChildren: boolean;
  loading: boolean;
  onRetry: () => void;
  onDismiss: () => void;
}

/** Banner galat monitor ibu: layar penuh saat muat pertama gagal, banner saat refresh gagal. */
export default function IbuMonitorAlerts(props: Props) {
  return (
    <>
      <Show when={props.err && !props.hasChildren && !props.loading}>
        <ErrorPage embedded detail={props.err} onRetry={props.onRetry} />
      </Show>
      <Show when={props.err && props.hasChildren}>
        <div class="alert alert-err" role="alert">
          <img
            src={mascotSad}
            alt=""
            class="alert-mascot"
            width="38"
            height="38"
          />
          <span>{props.err}</span>
          <button
            type="button"
            class="btn btn-outline btn-sm"
            onClick={() => props.onRetry()}
          >
            Coba lagi
          </button>
          <button
            type="button"
            aria-label="Tutup pesan"
            class="alert-close"
            onClick={props.onDismiss}
          >
            ×
          </button>
        </div>
      </Show>
    </>
  );
}
