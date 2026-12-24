import { Show } from "solid-js";
import { periodLabelHuman } from "@client/lib/format";
import type { ImportRunDetail } from "@client/api";
import {
  IMPORT_STATUS_LABEL,
  IMPORT_STATUS_TONE,
  importCountsSuffix,
} from "@client/features/bidan/import/helpers";

interface Props {
  run: ImportRunDetail["importRun"];
  blocked: boolean | undefined;
  blockReason: string | null | undefined;
  confirmed: boolean;
  onBackImport: () => void;
  onOpenAgent: () => void;
  onConfirm: () => void;
}

/** Panel kepala validasi: ringkasan impor, penolakan utuh, dan status konfirmasi. */
export default function ValidationStatusPanels(props: Props) {
  return (
    <>
      <div class="panel">
        <div
          style={{
            display: "flex",
            "align-items": "center",
            gap: "8px",
            "flex-wrap": "wrap",
          }}
        >
          <h2 style={{ margin: 0 }}>
            Validasi impor {periodLabelHuman(props.run.period_label)}
          </h2>
          <span
            class={`chip ${IMPORT_STATUS_TONE[props.run.status] ?? "chip-grey"}`}
          >
            {IMPORT_STATUS_LABEL[props.run.status] ?? props.run.status}
          </span>
          <span class="small muted num">
            diterima {props.run.accepted_count} · ditolak{" "}
            {props.run.rejected_count}
            {importCountsSuffix(props.run)}
          </span>
        </div>
        <p class="small muted" style={{ margin: "8px 0 0" }}>
          Setiap baris file diperiksa formatnya: tanggal dan angka yang masuk
          akal, anak ganda, dan alias yang dikenal. Baris berstatus{" "}
          <b>Ditolak</b> tidak akan dimasukkan ke data.
        </p>
      </div>

      <Show when={props.blocked}>
        <div class="panel" style={{ "border-color": "var(--rose-border)" }}>
          <h2 style={{ color: "var(--rose)" }}>
            Impor ditolak — perlu revisi file
          </h2>
          <p class="small" style={{ margin: "0 0 12px" }}>
            {props.blockReason} Tidak ada baris yang dimasukkan ke data dari
            impor ini. Bidan bisa memperbaiki barisnya langsung pada tabel di
            bawah (tombol Perbaiki), atau memperbaiki file di sumbernya lalu
            unggah ulang.
          </p>
          <button type="button" class="btn btn-sm" onClick={props.onBackImport}>
            Kembali ke Impor Data
          </button>
        </div>
      </Show>

      <Show when={!props.blocked}>
        <Show
          when={props.confirmed}
          fallback={
            <div class="panel">
              <h2>Sudah diperiksa — siap dikonfirmasi</h2>
              <p class="small muted" style={{ margin: "0 0 12px" }}>
                Baris berstatus <b>Diterima</b> akan masuk ke data dan boleh
                dipindai agen. Baris <b>Ditolak</b> tidak ikut masuk — perbaiki
                langsung pada barisnya di tabel bawah bila perlu.
              </p>
              <button
                type="button"
                class="btn btn-sm"
                onClick={props.onConfirm}
              >
                Konfirmasi impor
              </button>
            </div>
          }
        >
          <div class="panel">
            <h2>Impor terkonfirmasi</h2>
            <p class="small muted" style={{ margin: "0 0 12px" }}>
              Data periode {periodLabelHuman(props.run.period_label)} sudah bisa
              dipindai agen.
            </p>
            <button
              type="button"
              class="btn btn-sm"
              onClick={props.onOpenAgent}
            >
              Buka Pindaian Agen
            </button>
          </div>
        </Show>
      </Show>
    </>
  );
}
