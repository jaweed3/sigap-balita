import { createSignal, onMount, Show } from "solid-js";
import { bidanApi, type ImportRunDetail } from "../../../api";

/**
 * Baris status singkat data impor di halaman ini. Urusan impor SENGAJA
 * di halaman Impor Data terpisah — di sini hanya status terakhirnya,
 * supaya bidan melihat prasyarat pindaian tanpa mencampur dua urusan.
 * `undefined` = belum dimuat (strip tidak tampil dulu).
 */
export default function ImportStatusStrip(props: {
  onDetail?: (d: ImportRunDetail | null | undefined) => void;
}) {
  const [detail, setDetail] = createSignal<ImportRunDetail | null | undefined>(
    undefined,
  );
  onMount(async () => {
    try {
      const d = (await bidanApi.latestImport()).importRun;
      setDetail(d);
      props.onDetail?.(d);
    } catch {
      setDetail(null);
      props.onDetail?.(null);
    }
  });
  const run = () => detail()?.importRun;
  const confirmed = () =>
    run()?.status === "CONFIRMED" || run()?.status === "IMPORTED";
  const blocked = () => detail()?.validation.blocked === true;
  return (
    <Show when={detail() !== undefined}>
      <div
        class="panel"
        style={{
          display: "flex",
          "align-items": "center",
          gap: "12px",
          "flex-wrap": "wrap",
        }}
      >
        <div style={{ flex: "1", "min-width": "220px" }}>
          <strong>Data yang dipindai</strong>
          <div class="small muted">
            <Show
              when={run()}
              fallback="Belum ada data impor — unggah data register dulu sebelum agen bisa memindai."
            >
              {(r) => (
                <>
                  Impor periode <span class="num">{r().period_label}</span>{" "}
                  {confirmed()
                    ? "sudah dikonfirmasi dan siap dipindai."
                    : blocked()
                      ? "ditolak utuh dan belum bisa dikonfirmasi — perbaiki barisnya di Validasi Impor atau unggah ulang file yang benar. Agen berjalan lagi setelah ada impor terkonfirmasi terbaru."
                      : "belum dikonfirmasi — agen tidak akan berjalan sampai Bidan menekan Konfirmasi impor."}
                </>
              )}
            </Show>
          </div>
        </div>
        <span
          class={`chip ${
            !run()
              ? "chip-grey"
              : confirmed()
                ? "chip-teal"
                : blocked()
                  ? "chip-red"
                  : "chip-amber"
          }`}
        >
          {!run()
            ? "Belum ada data"
            : confirmed()
              ? "Terkonfirmasi"
              : blocked()
                ? "Perlu revisi file"
                : "Menunggu konfirmasi"}
        </span>
        <a class="btn btn-outline btn-sm" href="#/import">
          Buka Impor Data
        </a>
      </div>
    </Show>
  );
}
