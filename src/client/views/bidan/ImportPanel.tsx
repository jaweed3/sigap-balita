import { createSignal, For, onMount, Show } from "solid-js";
import { bidanApi, type ImportRunDetail } from "../../api";
import LoadingOverlay from "../../components/LoadingOverlay";
import mascotLoading from "../../assets/mascot-loading.png"; // pose menunggu — overlay validasi impor
import type { ActFn } from "./types";

export const IMPORT_STATUS_LABEL: Record<string, string> = {
  UPLOADED: "Menunggu konfirmasi bidan",
  NEEDS_ATTENTION: "Perlu perhatian — ada baris ditolak",
  VALIDATING: "Sedang divalidasi…",
  CONFIRMED: "Terkonfirmasi — siap dipindai agen",
  IMPORTED: "Terkonfirmasi — siap dipindai agen",
};

export const IMPORT_STATUS_TONE: Record<string, string> = {
  UPLOADED: "chip-amber",
  NEEDS_ATTENTION: "chip-amber",
  VALIDATING: "chip-grey",
  CONFIRMED: "chip-teal",
  IMPORTED: "chip-teal",
};

/**
 * Panel impor data register (Tahap 1): unggah 1 file register lebar
 * (Format 2) atau 3 CSV tidy → halaman Validasi Impor per baris →
 * konfirmasi bidan. Agen hanya boleh berjalan atas impor yang sudah
 * terkonfirmasi (guard di server).
 */
export default function ImportPanel(props: {
  act: ActFn;
  /** Dipanggil sesudah unggahan tervalidasi — halaman induk berpindah ke Validasi Impor. */
  onValidated?: (importRunId: string) => void;
}) {
  const act = props.act;
  const [period, setPeriod] = createSignal("");
  const [childrenFile, setChildrenFile] = createSignal<File | null>(null);
  const [measurementsFile, setMeasurementsFile] = createSignal<File | null>(
    null,
  );
  const [immunizationsFile, setImmunizationsFile] = createSignal<File | null>(
    null,
  );
  const [detail, setDetail] = createSignal<ImportRunDetail | null>(null);
  const [localError, setLocalError] = createSignal("");
  const [uploading, setUploading] = createSignal(false);
  const [mode, setMode] = createSignal<"register" | "triple">("register");
  const [registerFile, setRegisterFile] = createSignal<File | null>(null);

  onMount(async () => {
    try {
      const latest = await bidanApi.latestImport();
      if (latest.importRun) {
        setDetail(latest.importRun);
        setPeriod(latest.importRun.importRun.period_label);
      }
    } catch {
      // Panel tetap berguna tanpa status awal — unggahan baru akan mengisinya.
    }
  });

  function upload() {
    setLocalError("");
    if (!period().trim()) {
      setLocalError(
        "Isi periode impor dulu (format YYYY-MM, contoh: 2026-12).",
      );
      return;
    }
    if (mode() === "register" && !registerFile()) {
      setLocalError(
        "Pilih satu file register dulu — atau unduh templatenya dan isi sesuai register.",
      );
      return;
    }
    if (
      mode() === "triple" &&
      (!childrenFile() || !measurementsFile() || !immunizationsFile())
    ) {
      setLocalError(
        "Pilih ketiga file dulu: children.csv, measurements.csv, immunizations.csv.",
      );
      return;
    }
    // Overlay validasi lokal (bukan overlay aksi global): teks & pose
    // khusus memeriksa data; sesudah selesai langsung ke halaman Validasi.
    void (async () => {
      setUploading(true);
      try {
        const form = new FormData();
        form.append("period", period().trim());
        if (mode() === "register") {
          form.append("register", registerFile() as File);
        } else {
          form.append("children", childrenFile() as File);
          form.append("measurements", measurementsFile() as File);
          form.append("immunizations", immunizationsFile() as File);
        }
        const d = await bidanApi.uploadImport(form);
        setDetail(d);
        props.onValidated?.(d.importRun.id);
      } catch (e: unknown) {
        setLocalError(
          e instanceof Error ? e.message : "Unggah impor gagal. Coba lagi.",
        );
      } finally {
        setUploading(false);
      }
    })();
  }

  function confirm() {
    const d = detail();
    if (!d) return;
    void act(async () => {
      const next = await bidanApi.confirmImport(d.importRun.id);
      setDetail(next);
      return next;
    }, "Impor terkonfirmasi — sekarang agen boleh dijalankan dari Pindaian Agen.");
  }

  const run = () => detail()?.importRun;
  const needsConfirmation = () =>
    run()?.status === "UPLOADED" || run()?.status === "NEEDS_ATTENTION";

  return (
    <>
      <LoadingOverlay
        show={uploading()}
        message="Sebentar ya, kami cek dulu datanya…"
        delayMs={0}
        mascot={mascotLoading}
      />
      <div class="panel">
        <h2>Impor data register</h2>
        <p class="small muted" style={{ margin: "0 0 12px" }}>
          Unggah data bulan berjalan: satu file register lengkap (paling mudah —
          isinya mengikuti buku register), atau tiga file ekspor terpisah bila
          data didapat dari sistem. Setiap baris diperiksa formatnya; baris yang
          gagal tidak akan dimasukkan ke data. Impor ulang periode yang sama
          tidak menggandakan data.
        </p>

        <div class="field">
          <label for="import-period">Periode impor (YYYY-MM)</label>
          <input
            id="import-period"
            type="text"
            placeholder="2026-12"
            value={period()}
            onInput={(e) => setPeriod(e.currentTarget.value)}
          />
        </div>
        <div style={{ display: "flex", gap: "8px", "margin-bottom": "14px" }}>
          <button
            type="button"
            class={
              mode() === "register" ? "btn btn-sm" : "btn btn-outline btn-sm"
            }
            onClick={() => setMode("register")}
          >
            1 file register
          </button>
          <button
            type="button"
            class={
              mode() === "triple" ? "btn btn-sm" : "btn btn-outline btn-sm"
            }
            onClick={() => setMode("triple")}
          >
            3 file terpisah
          </button>
        </div>

        <Show when={mode() === "register"}>
          <div class="field">
            <label for="import-register">
              File register lengkap — satu CSV
            </label>
            <input
              id="import-register"
              type="file"
              accept=".csv,text/csv"
              onChange={(e) =>
                setRegisterFile(e.currentTarget.files?.[0] ?? null)
              }
            />
            <div class="small muted" style={{ "margin-top": "4px" }}>
              Satu baris per anak. Kolom <span class="num">bb_2026_01</span> dst
              diisi bila anak ditimbang bulan itu; isi{" "}
              <span class="num">BGM</span> di kolom{" "}
              <span class="num">ket_…</span> bila di bawah garis merah.
            </div>
            <a
              class="btn btn-outline btn-sm"
              href="/template-register.csv"
              download="template-register.csv"
              style={{ "margin-top": "8px" }}
            >
              Unduh template register
            </a>
          </div>
        </Show>

        <Show when={mode() === "triple"}>
          <div class="field">
            <label for="import-children">Anak — children.csv</label>
            <input
              id="import-children"
              type="file"
              accept=".csv,text/csv"
              onChange={(e) =>
                setChildrenFile(e.currentTarget.files?.[0] ?? null)
              }
            />
          </div>
          <div class="field">
            <label for="import-measurements">
              Penimbangan — measurements.csv
            </label>
            <input
              id="import-measurements"
              type="file"
              accept=".csv,text/csv"
              onChange={(e) =>
                setMeasurementsFile(e.currentTarget.files?.[0] ?? null)
              }
            />
          </div>
          <div class="field">
            <label for="import-immunizations">
              Imunisasi — immunizations.csv
            </label>
            <input
              id="import-immunizations"
              type="file"
              accept=".csv,text/csv"
              onChange={(e) =>
                setImmunizationsFile(e.currentTarget.files?.[0] ?? null)
              }
            />
          </div>
        </Show>

        <Show when={localError()}>
          <p class="small" style={{ color: "var(--rose, #b91c1c)" }}>
            {localError()}
          </p>
        </Show>

        <button
          type="button"
          class="btn btn-sm"
          disabled={uploading()}
          onClick={upload}
        >
          Unggah &amp; validasi
        </button>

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
                    </span>
                  </div>
                )}
              </For>

              <Show when={detail()?.validation.blocked}>
                <p
                  class="small"
                  style={{ margin: "10px 0 0", color: "var(--rose)" }}
                >
                  <b>Impor ini ditolak utuh.</b> {detail()?.validation.reason}{" "}
                  Tidak ada baris yang dimasukkan ke data — perbaiki file lalu
                  unggah ulang.
                </p>
              </Show>

              <Show when={(detail()?.errors ?? []).length > 0}>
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
                  <For each={detail()?.errors ?? []}>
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
                  Perbaiki baris di atas di sumbernya, atau abaikan baris itu —
                  konfirmasi tetap bisa dilanjutkan untuk baris yang diterima.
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

              <Show when={needsConfirmation() && !detail()?.validation.blocked}>
                <div style={{ "margin-top": "12px" }}>
                  <button type="button" class="btn btn-sm" onClick={confirm}>
                    Konfirmasi impor
                  </button>
                  <span class="small muted" style={{ "margin-left": "8px" }}>
                    Agen hanya boleh berjalan atas impor yang sudah
                    dikonfirmasi.
                  </span>
                </div>
              </Show>
            </div>
          )}
        </Show>
      </div>
    </>
  );
}
