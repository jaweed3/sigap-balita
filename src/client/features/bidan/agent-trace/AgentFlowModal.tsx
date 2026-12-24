import { createEffect, onCleanup, Show } from "solid-js";
import AgentFlowPanel from "@client/features/bidan/agent-trace/AgentFlowPanel";
import Modal from "@client/components/Modal";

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
    onCleanup(() => {
      document.getElementById("agent-flow-trigger")?.focus();
    });
  });

  return (
    <Show when={props.open}>
      <Modal
        labelledBy="agent-flow-title"
        cardClass="modal-card modal-wide"
        onClose={props.onClose}
      >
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
        <AgentFlowPanel toolCalls={props.toolCalls} agentRun={props.agentRun} />
      </Modal>
    </Show>
  );
}
