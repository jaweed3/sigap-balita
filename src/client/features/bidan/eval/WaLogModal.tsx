import { createEffect, onCleanup, Show } from "solid-js";
import WaLogPanel from "@client/features/bidan/visits/WaLogPanel";
import Modal from "@client/components/Modal";

/**
 * Popup Komunikasi WhatsApp: log WA di modal supaya halaman Evaluasi
 * tetap pendek. Isi = WaLogPanel tanpa kepala panelnya sendiri
 * (judul di modal). Tutup lewat Tutup/Esc/klik latar; fokus kembali
 * ke tombol pemicu.
 */
export default function WaLogModal(props: {
  open: boolean;
  messages: any[];
  onOpenTask?: (taskId: string) => void;
  onReload?: () => void;
  onClose: () => void;
}) {
  createEffect(() => {
    if (!props.open) return;
    onCleanup(() => {
      document.getElementById("wa-open-trigger")?.focus();
    });
  });

  return (
    <Show when={props.open}>
      <Modal
        labelledBy="wa-log-title"
        cardClass="modal-card modal-wide"
        onClose={props.onClose}
      >
        <div class="agent-flow-modal-head">
          <h2 id="wa-log-title" style={{ margin: 0 }}>
            Komunikasi WhatsApp
          </h2>
          <button
            type="button"
            class="btn btn-outline btn-sm"
            onClick={() => props.onClose()}
          >
            Tutup
          </button>
        </div>
        <p class="small muted" style={{ margin: "0 0 12px" }}>
          Pesan yang terkirim dan balasan ibu. Lihat yang perlu perhatian dulu;
          isi pesan dibuka bila ingin memeriksa.
        </p>
        <WaLogPanel
          hideHeader
          messages={props.messages}
          onOpenTask={props.onOpenTask}
          onReload={props.onReload}
        />
      </Modal>
    </Show>
  );
}
