import { For, Show } from "solid-js";
import type { ImportRunDetail } from "../../../api";
import {
  IMPORT_STATUS_LABEL,
  IMPORT_STATUS_TONE,
  importCountsSuffix,
} from "./helpers";

interface Props {
  detail: ImportRunDetail | null;
  onValidated?: (importRunId: string) => void;
  onConfirm: () => void;
}

/** Ringkasan hasil impor terakhir: status, hitungan per file, galat, dan konfirmasi. */
export default function ImportStatusSummary(props: Props) {
  const run = () => props.detail?.importRun;
  const needsConfirmation = () =>
    run()?.status === "UPLOADED" || run()?.status === "NEEDS_ATTENTION";

  return (
    <Show when={run()}>
      {(r) => (
        <div style={{ "margin-top": "16px" }}>
          <div
            style={{
              display: "flex",
              "align-items": "center",
              gap: "8px",
              "flex-wrap": "wrap",
            }}
          >
            <strong>
              Impor periode <span class="num">{r().period_label}</span>
            </strong>
            <span
              class={`chip ${IMPORT_STATUS_TONE[r().status] ?? "chip-grey"}`}
            >
              {IMPORT_STATUS_LABEL[r().status] ?? r().status}
            </span>
            <span class="small muted num">
              diterima {r().accepted_count} · ditolak {r().rejected_count}
              {importCountsSuffix(r())}
            </span>
          </div>

          <For each={r().files}>
            {(f) => (
              <div
                class="small"
                style={{
                  display: "flex",
                  "justify-content": "space-between",
                  padding: "6px 0",
                  "border-bottom": "1px solid var(--line)",
                }}
              >
                <span class="num">{f.file}</span>
                <span class="num">
                  diterima {f.accepted} · ditolak {f.rejected}
                  {importCountsSuffix(f)}
                </span>
              </div>
            )}
          </For>

          <Show
            when={
              r().accepted_count > 0 &&
              r().rejected_count === 0 &&
              (r().unchanged_count ?? 0) > 0 &&
              (r().updated_count ?? 0) === 0 &&
              r().accepted_count === (r().unchanged_count ?? 0)
            }
          >
            <p class="small muted" style={{ margin: "10px 0 0" }}>
              Semua baris pada file ini sudah tercatat sama di sistem — tidak
              ada data baru yang ditambahkan. Aman untuk melewatkannya, atau
              konfirmasi untuk menandai periode ini selesai dicatat.
            </p>
          </Show>

          <Show when={props.detail?.validation.blocked}>
            <p
              class="small"
              style={{ margin: "10px 0 0", color: "var(--rose)" }}
            >
              <b>Impor ini ditolak utuh.</b> {props.detail?.validation.reason}{" "}
              Tidak ada baris yang dimasukkan ke data — perbaiki file lalu
              unggah ulang.
            </p>
          </Show>

          <Show when={(props.detail?.errors ?? []).length > 0}>
            <div
              class="small"
              style={{
                "margin-top": "10px",
                display: "grid",
                gap: "4px",
                "max-height": "180px",
                overflow: "auto",
              }}
            >
              <For each={props.detail?.errors ?? []}>
                {(e) => (
                  <div>
                    <span class="num">{e.source_file}</span> baris{" "}
                    <span class="num">{e.row_number}</span> —{" "}
                    <b>{e.error_code}</b>: {e.error_message}
                  </div>
                )}
              </For>
            </div>
            <p class="small muted" style={{ margin: "8px 0 0" }}>
              Perbaiki baris di atas langsung di halaman Validasi Impor (tombol
              Perbaiki pada tiap baris), atau abaikan baris itu — konfirmasi
              tetap bisa dilanjutkan untuk baris yang diterima.
            </p>
          </Show>

          <div style={{ "margin-top": "12px" }}>
            <button
              type="button"
              class="btn btn-outline btn-sm"
              onClick={() => props.onValidated?.(r().id)}
            >
              Lihat hasil validasi per baris
            </button>
          </div>

          <Show when={needsConfirmation() && !props.detail?.validation.blocked}>
            <div style={{ "margin-top": "12px" }}>
              <button
                type="button"
                class="btn btn-sm"
                onClick={props.onConfirm}
              >
                Konfirmasi impor
              </button>
              <span class="small muted" style={{ "margin-left": "8px" }}>
                Agen hanya boleh berjalan atas impor yang sudah dikonfirmasi.
              </span>
            </div>
          </Show>
        </div>
      )}
    </Show>
  );
}
