import { createSignal, onMount, Show } from "solid-js";
import { bidanApi, type ImportRunDetail } from "../../api";
import LoadingOverlay from "../../components/LoadingOverlay";
import mascotLoading from "../../assets/mascot-loading.png"; // pose menunggu — overlay validasi impor
import type { ActFn } from "./types";
import { currentPeriodLabel, isValidPeriodText } from "./importPanel/helpers";
import ImportDropzone from "./importPanel/ImportDropzone";
import ImportFileSlots from "./importPanel/ImportFileSlots";
import ImportStatusSummary from "./importPanel/ImportStatusSummary";
import { useImportPanelActions } from "./importPanel/useImportPanelActions";

export {
  IMPORT_STATUS_LABEL,
  IMPORT_STATUS_TONE,
  classifyImportFile,
  currentPeriodLabel,
  detectPeriodFromText,
  importCountsSuffix,
  isValidPeriodText,
} from "./importPanel/helpers";
export type { ImportFileKind } from "./importPanel/helpers";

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
  const [detail, setDetail] = createSignal<ImportRunDetail | null>(null);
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

  const { chooseMode, maybeDetectPeriod, applyFiles, upload, confirm } =
    useImportPanelActions({
      act,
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
      setDetail,
      setLocalError,
      setUploading,
      setDetectNote,
      detail,
    });

  const pickFile =
    (setFile: (file: File | null) => void) => (file: File | null) => {
      setFile(file);
      if (file) void maybeDetectPeriod(file);
    };

  onMount(async () => {
    try {
      const latest = await bidanApi.latestImport();
      if (latest.importRun) {
        setDetail(latest.importRun);
      }
    } catch {
      // Panel tetap berguna tanpa status awal — unggahan baru akan mengisinya.
    }
  });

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
          <label for="import-period">Periode impor</label>
          <input
            id="import-period"
            type="month"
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

        <ImportFileSlots
          mode={mode()}
          registerFile={registerFile()}
          childrenFile={childrenFile()}
          measurementsFile={measurementsFile()}
          immunizationsFile={immunizationsFile()}
          onModeChange={chooseMode}
          onRegisterPick={pickFile(setRegisterFile)}
          onChildrenPick={pickFile(setChildrenFile)}
          onMeasurementsPick={pickFile(setMeasurementsFile)}
          onImmunizationsPick={pickFile(setImmunizationsFile)}
        />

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

        <ImportStatusSummary
          detail={detail()}
          onValidated={props.onValidated}
          onConfirm={confirm}
        />
      </div>
    </>
  );
}
