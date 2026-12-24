import { createEffect, onCleanup, Show } from "solid-js";
import WaLogPanel from "@client/features/bidan/visits/WaLogPanel";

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
      document.getElementById("wa-open-trigger")?.focus();
    });
  });

  return (
    <Show when={props.open}>
      <div
        class="modal-backdrop"
        role="dialog"
        aria-modal="true"
        aria-labelledby="wa-log-title"
        onClick={(e) => {
          if (e.target === e.currentTarget) props.onClose();
        }}
      >
        <div class="modal-card modal-wide">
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
            Pesan yang terkirim dan balasan ibu. Lihat yang perlu perhatian
            dulu; isi pesan dibuka bila ingin memeriksa.
          </p>
          <WaLogPanel
            hideHeader
            messages={props.messages}
            onOpenTask={props.onOpenTask}
          />
        </div>
      </div>
    </Show>
  );
}
