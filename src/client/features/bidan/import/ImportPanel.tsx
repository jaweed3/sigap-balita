import { createSignal, Show, type Setter } from "solid-js";
import type { ImportRunDetail } from "@client/api";
import { PanelLoading } from "@client/components/Alert";
import {
  currentPeriodLabel,
  isValidPeriodText,
} from "@client/features/bidan/import/helpers";
import ImportDropzone from "@client/features/bidan/import/ImportDropzone";
import ImportFileSlots from "@client/features/bidan/import/ImportFileSlots";
import { useImportPanelActions } from "@client/features/bidan/import/useImportPanelActions";

export {
  IMPORT_STATUS_LABEL,
  IMPORT_STATUS_TONE,
  classifyImportFile,
  currentPeriodLabel,
  detectPeriodFromText,
  importCountsSuffix,
  isValidPeriodText,
} from "@client/features/bidan/import/helpers";
export type { ImportFileKind } from "@client/features/bidan/import/helpers";

/**
 * Panel impor data register (Tahap 1): unggah 1 file register lebar
 * (Format 2) atau 3 CSV tidy → halaman Validasi Impor per baris →
 * konfirmasi bidan. Agen hanya boleh berjalan atas impor yang sudah
 * terkonfirmasi (guard di server).
 *
 * Tampilan satu kolom terfokus: deteksi otomatis menjadi default, pilihan
 * manual dan status impor terakhir ditempatkan di bagian sekunder agar
 * bidan tidak dihadapkan pada banyak panel sekaligus.
 */
export default function ImportPanel(props: {
  /** Dipanggil sesudah unggahan tervalidasi — halaman induk berpindah ke Validasi Impor. */
  onValidated?: (importRunId: string) => void;
  /** Detail impor terakhir — dimiliki halaman induk (kartu Riwayat membacanya). */
  setDetail: Setter<ImportRunDetail | null>;
}) {
  // Default periode = bulan berjalan (bukan impor terakhir, yang bisa basi
  // dan diam-diam salah label). File yang dipilih akan menimpanya bila isi
  // file menunjukkan periode lain.
  const [period, setPeriod] = createSignal(currentPeriodLabel());
  const [childrenFile, setChildrenFile] = createSignal<File | null>(null);
  const [measurementsFile, setMeasurementsFile] = createSignal<File | null>(
    null,
  );
  const [immunizationsFile, setImmunizationsFile] = createSignal<File | null>(
    null,
  );
  const [localError, setLocalError] = createSignal("");
  const [uploading, setUploading] = createSignal(false);
  const initialMode: "register" | "triple" = (() => {
    try {
      return localStorage.getItem("sigap-import-mode") === "triple"
        ? "triple"
        : "register";
    } catch {
      return "register";
    }
  })();
  const [mode, setMode] = createSignal<"register" | "triple">(initialMode);
  const [registerFile, setRegisterFile] = createSignal<File | null>(null);
  const [detectNote, setDetectNote] = createSignal("");
  const [unknownFile, setUnknownFile] = createSignal<File | null>(null);
  const [showManual, setShowManual] = createSignal(false);

  const { chooseMode, maybeDetectPeriod, applyFiles, upload } =
    useImportPanelActions({
      onValidated: props.onValidated,
      period,
      setPeriod,
      mode,
      setMode,
      childrenFile,
      setChildrenFile,
      measurementsFile,
      setMeasurementsFile,
      immunizationsFile,
      setImmunizationsFile,
      registerFile,
      setRegisterFile,
      setDetail: props.setDetail,
      setLocalError,
      setUploading,
      setDetectNote,
      setUnknownFile,
    });

  /** Pemulihan file tak dikenal: bidan menentukan jenisnya sekali. */
  function assignUnknown(
    kind: "register" | "children" | "measurements" | "immunizations",
  ) {
    const file = unknownFile();
    if (!file) return;
    if (kind === "register") {
      chooseMode("register");
      setRegisterFile(file);
    } else {
      chooseMode("triple");
      if (kind === "children") setChildrenFile(file);
      if (kind === "measurements") setMeasurementsFile(file);
      if (kind === "immunizations") setImmunizationsFile(file);
    }
    void maybeDetectPeriod(file);
    setUnknownFile(null);
    const kindLabel = {
      register: "register lengkap",
      children: "data anak",
      measurements: "data penimbangan",
      immunizations: "data imunisasi",
    }[kind];
    setDetectNote(`File ${file.name} dipakai sebagai ${kindLabel}.`);
  }

  return (
    <>
      <div class="panel" aria-busy={uploading()}>
        <PanelLoading
          show={uploading()}
          message="Sebentar ya, kami cek dulu datanya…"
        />
        <div class="field">
          <label for="import-period">Periode impor</label>
          <input
            id="import-period"
            type="month"
            lang="id-ID"
            value={period()}
            onInput={(e) => setPeriod(e.currentTarget.value)}
          />
          <Show when={period().trim() && !isValidPeriodText(period())}>
            <div
              class="small"
              style={{ color: "var(--rose)", "margin-top": "4px" }}
            >
              Periode belum benar — contoh: 2026-12.
            </div>
          </Show>
          <div class="small muted" style={{ "margin-top": "4px" }}>
            Default bulan ini; otomatis mengikuti periode yang terbaca dari file
            yang dipilih.
          </div>
        </div>

        <ImportDropzone
          detectNote={detectNote()}
          onFiles={(files) => void applyFiles(files)}
        />

        <div class="impor-template-row">
          <a
            class="btn btn-outline btn-sm"
            href="/template-register.csv"
            download="template-register.csv"
          >
            Unduh template register
          </a>
          <button
            type="button"
            class="btn btn-outline btn-sm"
            aria-expanded={showManual()}
            onClick={() => setShowManual((v) => !v)}
          >
            {showManual() ? "Sembunyikan pilihan manual" : "Ubah pilihan file"}
          </button>
          <a class="btn btn-outline btn-sm" href="#/panduan">
            Lihat Panduan
          </a>
          <button
            type="button"
            class="btn btn-sm impor-submit"
            disabled={uploading()}
            onClick={upload}
          >
            Unggah &amp; validasi
          </button>
        </div>

        <Show when={showManual()}>
          <ImportFileSlots
            mode={mode()}
            registerFile={registerFile()}
            childrenFile={childrenFile()}
            measurementsFile={measurementsFile()}
            immunizationsFile={immunizationsFile()}
            onModeChange={chooseMode}
            onRegisterRemove={() => setRegisterFile(null)}
            onChildrenRemove={() => setChildrenFile(null)}
            onMeasurementsRemove={() => setMeasurementsFile(null)}
            onImmunizationsRemove={() => setImmunizationsFile(null)}
          />
        </Show>

        <Show when={unknownFile()}>
          {(file) => (
            <div class="alert alert-err" role="alert">
              <span>
                Jenis file <b>{file().name}</b> belum dikenali. File ini isinya
                apa?
              </span>
              <span
                style={{ display: "flex", gap: "6px", "flex-wrap": "wrap" }}
              >
                <button
                  type="button"
                  class="btn btn-outline btn-sm"
                  onClick={() => assignUnknown("register")}
                >
                  Register lengkap
                </button>
                <button
                  type="button"
                  class="btn btn-outline btn-sm"
                  onClick={() => assignUnknown("children")}
                >
                  Anak
                </button>
                <button
                  type="button"
                  class="btn btn-outline btn-sm"
                  onClick={() => assignUnknown("measurements")}
                >
                  Penimbangan
                </button>
                <button
                  type="button"
                  class="btn btn-outline btn-sm"
                  onClick={() => assignUnknown("immunizations")}
                >
                  Imunisasi
                </button>
                <button
                  type="button"
                  class="btn btn-outline btn-sm"
                  onClick={() => setUnknownFile(null)}
                >
                  Batalkan file ini
                </button>
              </span>
            </div>
          )}
        </Show>

        <Show when={localError()}>
          <p class="small" style={{ color: "var(--rose, #b91c1c)" }}>
            {localError()}
          </p>
        </Show>
      </div>
    </>
  );
}
