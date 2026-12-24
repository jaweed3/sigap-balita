import { createEffect, onCleanup, Show } from "solid-js";
import AgentFlowPanel from "@client/features/bidan/agent-trace/AgentFlowPanel";

/**
 * Popup "Cara agen menyusun daftar" — penjelasan proses agen atas
 * permintaan bidan (tidak pernah terbuka otomatis). Tutup lewat ×/Tutup,
 * Esc, atau klik latar; fokus kembali ke tombol pemicu saat tertutup.
 */
export default function AgentFlowModal(props: {
  open: boolean;
  toolCalls: any[];
  agentRun: any;
  onClose: () => void;
}) {
  createEffect(() => {
    if (!props.open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") props.onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    onCleanup(() => {
      window.removeEventListener("keydown", onKeyDown);
      document.getElementById("agent-flow-trigger")?.focus();
    });
  });

  return (
    <Show when={props.open}>
      <div
        class="modal-backdrop"
        role="dialog"
        aria-modal="true"
        aria-labelledby="agent-flow-title"
        onClick={(e) => {
          if (e.target === e.currentTarget) props.onClose();
        }}
      >
        <div class="modal-card modal-wide">
          <div class="agent-flow-modal-head">
            <h2 id="agent-flow-title" style={{ margin: 0 }}>
              Cara agen menyusun daftar
            </h2>
            <button
              type="button"
              class="btn btn-outline btn-sm"
              onClick={() => props.onClose()}
            >
              Tutup
            </button>
          </div>
          <AgentFlowPanel
            toolCalls={props.toolCalls}
            agentRun={props.agentRun}
          />
        </div>
      </div>
    </Show>
  );
}
