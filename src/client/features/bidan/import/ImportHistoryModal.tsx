import { createEffect, createSignal, For, onCleanup, Show } from "solid-js";
import { bidanApi, type ImportRunDetail } from "@client/api";
import type { ActFn } from "@client/features/bidan/shared/types";
import {
  IMPORT_STATUS_LABEL,
  IMPORT_STATUS_TONE,
  importCountsSuffix,
} from "@client/features/bidan/import/helpers";

/**
 * Popup Riwayat Impor ("Lihat Semua"): semua impor posyandu terbaru
 * dulu dari GET /api/imports. Dari sini bidan bisa membuka hasil
 * validasi per baris atau mengonfirmasi impor yang masih menunggu —
 * sama seperti aksi di ringkasan panel impor.
 */
export default function ImportHistoryModal(props: {
  open: boolean;
  act: ActFn;
  onValidated: (importRunId: string) => void;
  onConfirmed: () => void;
  onClose: () => void;
}) {
  const [runs, setRuns] = createSignal<ImportRunDetail[] | null>(null);

  async function load() {
    try {
      const data = await bidanApi.importHistory();
      setRuns(data.imports ?? []);
    } catch {
      setRuns([]);
    }
  }

  createEffect(() => {
    if (!props.open) return;
    setRuns(null);
    void load();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") props.onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    onCleanup(() => {
      window.removeEventListener("keydown", onKeyDown);
      document.getElementById("import-history-trigger")?.focus();
    });
  });

  function confirmRun(runId: string) {
    void props
      .act(async () => bidanApi.confirmImport(runId), "Impor dikonfirmasi.")
      .then(() => {
        void load();
        props.onConfirmed();
      });
  }

  return (
    <Show when={props.open}>
      <div
        class="modal-backdrop"
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-history-title"
        onClick={(e) => {
          if (e.target === e.currentTarget) props.onClose();
        }}
      >
        <div class="modal-card modal-wide">
          <div class="agent-flow-modal-head">
            <h2 id="import-history-title" style={{ margin: 0 }}>
              Riwayat Impor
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
            Semua impor posyandu ini, terbaru dulu. Konfirmasi hanya untuk impor
            yang masih menunggu.
          </p>
          <Show
            when={runs()}
            fallback={<p class="small muted">Memuat riwayat…</p>}
          >
            {(list) => (
              <Show
                when={list().length > 0}
                fallback={
                  <p class="small muted" style={{ margin: 0 }}>
                    Belum ada riwayat impor.
                  </p>
                }
              >
                <div class="impor-history-list">
                  <For each={list()}>
                    {(d) => {
                      const r = d.importRun;
                      const needsConfirmation =
                        r.status === "UPLOADED" ||
                        r.status === "NEEDS_ATTENTION";
                      return (
                        <div class="impor-history-run">
                          <div class="impor-history-head">
                            <strong>
                              Periode <span class="num">{r.period_label}</span>
                            </strong>
                            <span
                              class={`chip ${IMPORT_STATUS_TONE[r.status] ?? "chip-grey"}`}
                            >
                              {IMPORT_STATUS_LABEL[r.status] ?? r.status}
                            </span>
                          </div>
                          <div class="small muted num">
                            diterima {r.accepted_count} · ditolak{" "}
                            {r.rejected_count}
                            {importCountsSuffix(r)}
                          </div>
                          <For each={r.files}>
                            {(f) => (
                              <div class="impor-history-file">
                                <span class="num">{f.file}</span>
                                <span class="muted num">
                                  Diterima {f.accepted} · Ditolak {f.rejected}
                                  {importCountsSuffix(f)}
                                </span>
                              </div>
                            )}
                          </For>
                          <Show when={d.validation.blocked}>
                            <p
                              class="small"
                              style={{ margin: 0, color: "var(--rose)" }}
                            >
                              <b>Impor ini ditolak utuh.</b>{" "}
                              {d.validation.reason} Tidak ada baris yang
                              dimasukkan ke data — perbaiki file lalu unggah
                              ulang.
                            </p>
                          </Show>
                          <div class="impor-history-actions">
                            <button
                              type="button"
                              class="btn btn-outline btn-sm"
                              onClick={() => {
                                props.onClose();
                                props.onValidated(r.id);
                              }}
                            >
                              Lihat hasil validasi per baris
                            </button>
                            <Show
                              when={needsConfirmation && !d.validation.blocked}
                            >
                              <button
                                type="button"
                                class="btn btn-sm"
                                onClick={() => confirmRun(r.id)}
                              >
                                Konfirmasi impor
                              </button>
                            </Show>
                          </div>
                        </div>
                      );
                    }}
                  </For>
                </div>
              </Show>
            )}
          </Show>
        </div>
      </div>
    </Show>
  );
}
