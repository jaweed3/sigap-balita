import type { Accessor, Setter } from "solid-js";
import { bidanApi, type ImportRunDetail } from "@client/api";
import type { ActFn } from "@client/features/bidan/shared/types";
import {
  classifyImportFile,
  detectPeriodFromText,
  isValidPeriodText,
  type ImportFileKind,
} from "@client/features/bidan/import/helpers";

export interface ImportPanelActionsDeps {
  act: ActFn;
  onValidated?: (importRunId: string) => void;
  period: Accessor<string>;
  setPeriod: Setter<string>;
  mode: Accessor<"register" | "triple">;
  setMode: Setter<"register" | "triple">;
  childrenFile: Accessor<File | null>;
  setChildrenFile: Setter<File | null>;
  measurementsFile: Accessor<File | null>;
  setMeasurementsFile: Setter<File | null>;
  immunizationsFile: Accessor<File | null>;
  setImmunizationsFile: Setter<File | null>;
  registerFile: Accessor<File | null>;
  setRegisterFile: Setter<File | null>;
  setDetail: Setter<ImportRunDetail | null>;
  setLocalError: Setter<string>;
  setUploading: Setter<boolean>;
  setDetectNote: Setter<string>;
  /** File yang jenisnya tak dikenali, menunggu bidan menentukannya. */
  setUnknownFile: Setter<File | null>;
  detail: Accessor<ImportRunDetail | null>;
}

/** Aksi panel impor: pilih mode, terima paket file, unggah, konfirmasi. */
export function useImportPanelActions(deps: ImportPanelActionsDeps) {
  const {
    act,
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
    setUnknownFile,
    detail,
    onValidated,
  } = deps;

  function chooseMode(next: "register" | "triple") {
    setMode(next);
    try {
      localStorage.setItem("sigap-import-mode", next);
    } catch {
      // penyimpanan tidak tersedia — mode hanya berlaku sesi ini
    }
  }

  async function readHead(file: File): Promise<string> {
    if (/\.xlsx$/i.test(file.name)) return ""; // biner: klasifikasi dari nama
    try {
      return await file.slice(0, 8192).text();
    } catch {
      return "";
    }
  }

  /** Terapkan periode terbaca dari isi file (diperiksa sekali per pemilihan). */
  async function maybeDetectPeriod(file: File): Promise<void> {
    const head = await readHead(file);
    const kind = classifyImportFile(file.name, head);
    if (kind !== "register" && kind !== "measurements") return;
    const detected = detectPeriodFromText(head);
    if (detected) setPeriod(detected);
  }

  async function applyFiles(files: File[]): Promise<void> {
    if (files.length === 0) return;
    setLocalError("");
    setUnknownFile(null);
    const classified: Array<{ file: File; kind: ImportFileKind | null }> = [];
    const periodCandidates: string[] = [];
    for (const f of files) {
      const head = await readHead(f);
      const kind = classifyImportFile(f.name, head);
      classified.push({ file: f, kind });
      // Periode hanya dari register/penimbangan — tanggal lahir anak atau
      // jatuh tempo imunisasi bukan penanda periode laporan.
      if (kind === "register" || kind === "measurements") {
        const detected = detectPeriodFromText(head);
        if (detected) periodCandidates.push(detected);
      }
    }
    if (periodCandidates.length > 0) {
      setPeriod(periodCandidates.sort().at(-1)!);
    }

    const register = classified.find((c) => c.kind === "register");
    if (register) {
      chooseMode("register");
      setRegisterFile(register.file);
      setDetectNote(
        `Terdeteksi: 1 file register (${register.file.name}).` +
          (classified.length > 1
            ? " File lain yang ikut dipilih diabaikan — register sudah lengkap dalam satu file."
            : ""),
      );
      return;
    }
    const byKind = (k: ImportFileKind) =>
      classified.find((c) => c.kind === k)?.file ?? null;
    const children = byKind("children");
    const measurements = byKind("measurements");
    const immunizations = byKind("immunizations");
    if (children) setChildrenFile(children);
    if (measurements) setMeasurementsFile(measurements);
    if (immunizations) setImmunizationsFile(immunizations);
    if (children || measurements || immunizations) {
      chooseMode("triple");
      const labels: string[] = [];
      if (children) labels.push("Anak");
      if (measurements) labels.push("Penimbangan");
      if (immunizations) labels.push("Imunisasi");
      const missing: string[] = [];
      if (!children && !childrenFile()) missing.push("Anak (children)");
      if (!measurements && !measurementsFile())
        missing.push("Penimbangan (measurements)");
      if (!immunizations && !immunizationsFile())
        missing.push("Imunisasi (immunizations)");
      setDetectNote(
        `Terdeteksi: ${labels.join(" + ")}.` +
          (missing.length > 0
            ? ` Masih kurang: ${missing.join(", ")} — tambahkan lewat kotak pilih file yang sama.`
            : " Paket lengkap, siap diunggah."),
      );
      return;
    }
    // Satu jalur tetap: file tak dikenal tidak dibuang diam-diam, bidan
    // menentukan jenisnya sekali lewat tombol pemulihan di panel.
    setUnknownFile(classified[0]?.file ?? null);
    setDetectNote(
      "Jenis file ini belum dikenali dari nama/isinya. Tentukan jenisnya di bawah, atau batalkan dan pilih file lain.",
    );
  }

  function upload() {
    setLocalError("");
    if (!isValidPeriodText(period())) {
      setLocalError(
        period().trim()
          ? "Periode belum benar — pakai pemilih bulan (tahun-bulan, contoh: 2026-12)."
          : "Isi periode impor dulu (tahun-bulan, contoh: 2026-12).",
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
        "Pilih ketiga file dulu lewat kotak di atas: children.csv, measurements.csv, immunizations.csv.",
      );
      return;
    }
    // Overlay validasi lokal (bukan overlay aksi global): teks & pose
    // khusus memeriksa data; sesudah selesai langsung ke halaman Validasi.
    void (async () => {
      setUploading(true);
      // Gagal unggah tidak boleh menyisakan ringkasan impor lama yang terlihat
      // seperti hasil percobaan ini — detail baru menggantikannya bila sukses.
      setDetail(null);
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
        onValidated?.(d.importRun.id);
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

  return { chooseMode, maybeDetectPeriod, applyFiles, upload, confirm };
}
