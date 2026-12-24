import { For, Show } from "solid-js";
import { periodLabelHuman } from "@client/lib/format";
import { IconClipboard } from "@client/components/Icons";
import type { ImportRunDetail } from "@client/api";
import {
  IMPORT_STATUS_LABEL,
  IMPORT_STATUS_TONE,
  importCountsSuffix,
} from "@client/features/bidan/import/helpers";

/**
 * Kartu Riwayat Impor Terakhir (kolom kanan halaman Impor): ringkasan
 * impor terakhir per file. Tombol "Lihat Semua" membuka popup
 * riwayat lengkap.
 */
export default function ImportHistoryCard(props: {
  detail: ImportRunDetail | null;
  onOpenHistory: () => void;
}) {
  const run = () => props.detail?.importRun;

  return (
    <div class="panel" style={{ "margin-bottom": "0" }}>
      <div class="agent-hero-head" style={{ "margin-bottom": "8px" }}>
        <div class="cycle-head" style={{ "margin-bottom": "0" }}>
          <span class="cycle-head-icon" aria-hidden="true">
            <IconClipboard size={16} />
          </span>
          <h2 class="impor-card-title">Riwayat Impor Terakhir</h2>
        </div>
        <button
          type="button"
          id="import-history-trigger"
          class="impor-link-btn"
          onClick={() => props.onOpenHistory()}
        >
          Lihat Semua →
        </button>
      </div>
      <Show
        when={run()}
        fallback={
          <p class="small muted" style={{ margin: 0 }}>
            Belum ada riwayat impor.
          </p>
        }
      >
        {(r) => (
          <>
            <div class="impor-history-head">
              <strong>Periode {periodLabelHuman(r().period_label)}</strong>
              <span
                class={`chip ${IMPORT_STATUS_TONE[r().status] ?? "chip-grey"}`}
              >
                {IMPORT_STATUS_LABEL[r().status] ?? r().status}
              </span>
            </div>
            <For each={r().files}>
              {(f) => (
                <div class="impor-history-file">
                  <span class="impor-check" aria-hidden="true">
                    ✓
                  </span>
                  <span class="num" style={{ flex: "1" }}>
                    {f.file}
                  </span>
                  <span class="muted num">
                    Diterima {f.accepted} · Ditolak {f.rejected}
                    {importCountsSuffix(f)}
                  </span>
                </div>
              )}
            </For>
            <p class="small muted num" style={{ margin: "8px 0 0" }}>
              diterima {r().accepted_count} · ditolak {r().rejected_count}
              {importCountsSuffix(r())}
            </p>
          </>
        )}
      </Show>
    </div>
  );
}
