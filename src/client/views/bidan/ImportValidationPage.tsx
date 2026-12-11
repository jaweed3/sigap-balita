import { createEffect, createSignal, For, onMount, Show } from "solid-js";
import {
  bidanApi,
  type ImportRowsResult,
  type ImportRunDetail,
} from "../../api";
import ErrorPage from "../../components/ErrorPage";
import LoadingOverlay from "../../components/LoadingOverlay";
import Pagination from "../../components/Pagination";
import mascotLoading from "../../assets/mascot-loading.png";
import { IMMUNIZATION_STATUS_LABEL } from "../../lib/format";
import { IMPORT_STATUS_LABEL, IMPORT_STATUS_TONE } from "./ImportPanel";
import type { ActFn } from "./types";

const FILE_TABS = [
  { file: "children.csv", label: "Anak" },
  { file: "measurements.csv", label: "Penimbangan" },
  { file: "immunizations.csv", label: "Imunisasi" },
] as const;

type FileTab = (typeof FILE_TABS)[number]["file"];
const PER_PAGE = 25;

/** Sel tabel per file dari payload CSV asli (kolom mengikuti format sample-data). */
function rowCells(
  file: FileTab,
  p: Record<string, string>,
): { headers: string[]; cells: string[] } {
  if (file === "children.csv") {
    return {
      headers: ["Alias", "Nama anak", "Tgl lahir", "JK", "RT/RW", "Ibu"],
      cells: [
        p.child_alias ?? "—",
        p.child_name_synthetic || p.child_name || "—",
        p.date_of_birth ?? "—",
        p.sex ?? "—",
        p.rt_rw || p.dusunt_rt || "—",
        p.mother_name_synthetic || p.mother_name || "—",
      ],
    };
  }
  if (file === "measurements.csv") {
    return {
      headers: ["Alias", "Periode", "Tanggal", "Berat", "Tinggi"],
      cells: [
        p.child_alias ?? "—",
        p.period || (p.measured_date ?? "").slice(0, 7) || "—",
        p.measured_date ?? "—",
        p.weight_kg ? `${p.weight_kg} kg` : "—",
        p.height_cm ? `${p.height_cm} cm` : "—",
      ],
    };
  }
  return {
    headers: ["Alias", "Vaksin", "Status", "Diberikan", "Jatuh tempo"],
    cells: [
      p.child_alias ?? "—",
      p.antigen ?? "—",
      IMMUNIZATION_STATUS_LABEL[p.dose_status ?? ""] ?? p.dose_status ?? "—",
      p.date_given || "—",
      p.due_date || "—",
    ],
  };
}

interface ImportValidationPageProps {
  importRunId?: string;
  act: ActFn;
  onBackImport: () => void;
  onOpenAgent: () => void;
}

/**
 * Halaman Validasi Impor: hasil periksa format per baris sesudah unggah.
 * Bidan melihat setiap baris dengan verdict Diterima/Ditolak + alasannya,
 * keputusan threshold (lolos / ditolak utuh), lalu mengonfirmasi di sini.
 * Baris yang ditolak tidak pernah masuk data — di impor yang lolos
 * ambang pun hanya baris berverdict Diterima yang dimasukkan.
 */
export default function ImportValidationPage(props: ImportValidationPageProps) {
  const act = props.act;
  const [detailSig, setDetailSig] = createSignal<ImportRunDetail | null>(null);
  const [loadError, setLoadError] = createSignal("");
  const [fileTab, setFileTab] = createSignal<FileTab>("children.csv");
  const [page, setPage] = createSignal(1);
  const [rowsData, setRowsData] = createSignal<ImportRowsResult | null>(null);
  const [rowsLoading, setRowsLoading] = createSignal(false);

  async function loadDetail() {
    setLoadError("");
    try {
      const detail = props.importRunId
        ? await bidanApi.importDetail(props.importRunId)
        : (await bidanApi.latestImport()).importRun;
      setDetailSig(detail);
    } catch (e: unknown) {
      setLoadError(
        e instanceof Error ? e.message : "Hasil validasi belum bisa dimuat.",
      );
    }
  }
  onMount(() => void loadDetail());

  createEffect(() => {
    const run = detailSig()?.importRun;
    const file = fileTab();
    const p = page();
    if (!run) return;
    setRowsLoading(true);
    void bidanApi
      .importRows(run.id, file, p, PER_PAGE)
      .then(setRowsData)
      .catch((e: unknown) =>
        setLoadError(
          e instanceof Error ? e.message : "Baris validasi belum bisa dimuat.",
        ),
      )
      .finally(() => setRowsLoading(false));
  });

  function confirm() {
    const d = detailSig();
    if (!d) return;
    void act(async () => {
      const next = await bidanApi.confirmImport(d.importRun.id);
      setDetailSig(next);
      return next;
    }, "Impor terkonfirmasi — sekarang agen boleh dijalankan dari Pindaian Agen.");
  }

  const run = () => detailSig()?.importRun;
  const confirmed = () =>
    run()?.status === "CONFIRMED" || run()?.status === "IMPORTED";
  const fileCounts = (file: string) =>
    run()?.files.find((f) => f.file === file) ?? null;
  const headers = () => rowCells(fileTab(), {}).headers;

  return (
    <>
      <LoadingOverlay show={rowsLoading()} mascot={mascotLoading} delayMs={0} />
      <Show
        when={!loadError()}
        fallback={
          <ErrorPage
            embedded
            detail={loadError()}
            onRetry={() => void loadDetail()}
          />
        }
      >
        <Show
          when={run()}
          fallback={
            <div class="panel">
              <h2>Belum ada impor untuk divalidasi</h2>
              <p class="small muted">
                Unggah data register dulu di halaman Impor Data — hasil
                periksaan format per baris akan tampil di sini.
              </p>
              <button
                type="button"
                class="btn btn-outline btn-sm"
                onClick={props.onBackImport}
              >
                Buka Impor Data
              </button>
            </div>
          }
        >
          {(r) => (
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
                    Validasi impor <span class="num">{r().period_label}</span>
                  </h2>
                  <span
                    class={`chip ${IMPORT_STATUS_TONE[r().status] ?? "chip-grey"}`}
                  >
                    {IMPORT_STATUS_LABEL[r().status] ?? r().status}
                  </span>
                  <span class="small muted num">
                    diterima {r().accepted_count} · ditolak {r().rejected_count}
                  </span>
                </div>
                <p class="small muted" style={{ margin: "8px 0 0" }}>
                  Setiap baris file diperiksa formatnya: tanggal dan angka yang
                  masuk akal, anak ganda, dan alias yang dikenal. Baris
                  berverdict <b>Ditolak</b> tidak akan dimasukkan ke data.
                </p>
              </div>

              <Show when={detailSig()?.validation.blocked}>
                <div
                  class="panel"
                  style={{ "border-color": "var(--rose-border)" }}
                >
                  <h2 style={{ color: "var(--rose)" }}>
                    Impor ditolak — perlu revisi file
                  </h2>
                  <p class="small" style={{ margin: "0 0 12px" }}>
                    {detailSig()?.validation.reason} Tidak ada baris yang
                    dimasukkan ke data dari impor ini. Perbaiki file di
                    sumbernya (ekspor ulang dari register), lalu unggah ulang.
                  </p>
                  <button
                    type="button"
                    class="btn btn-sm"
                    onClick={props.onBackImport}
                  >
                    Kembali ke Impor Data
                  </button>
                </div>
              </Show>

              <Show when={!detailSig()?.validation.blocked}>
                <Show
                  when={confirmed()}
                  fallback={
                    <div class="panel">
                      <h2>Sudah diperiksa — siap dikonfirmasi</h2>
                      <p class="small muted" style={{ margin: "0 0 12px" }}>
                        Baris berverdict <b>Diterima</b> akan masuk ke data dan
                        boleh dipindai agen. Baris <b>Ditolak</b> tidak ikut
                        masuk — perbaiki di sumbernya bila perlu.
                      </p>
                      <button
                        type="button"
                        class="btn btn-sm"
                        onClick={confirm}
                      >
                        Konfirmasi impor
                      </button>
                    </div>
                  }
                >
                  <div class="panel">
                    <h2>Impor terkonfirmasi</h2>
                    <p class="small muted" style={{ margin: "0 0 12px" }}>
                      Data periode <span class="num">{r().period_label}</span>{" "}
                      sudah bisa dipindai agen.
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

              <div class="panel">
                <div
                  style={{
                    display: "flex",
                    gap: "8px",
                    "flex-wrap": "wrap",
                    "margin-bottom": "14px",
                  }}
                >
                  <For each={FILE_TABS}>
                    {(tab) => {
                      const counts = () => fileCounts(tab.file);
                      return (
                        <button
                          type="button"
                          class={
                            fileTab() === tab.file
                              ? "btn btn-sm"
                              : "btn btn-outline btn-sm"
                          }
                          onClick={() => {
                            setFileTab(tab.file);
                            setPage(1);
                          }}
                        >
                          {tab.label}
                          <span class="num">
                            ({counts()?.accepted ?? 0} diterima ·{" "}
                            {counts()?.rejected ?? 0} ditolak)
                          </span>
                        </button>
                      );
                    }}
                  </For>
                </div>

                <div style={{ overflow: "auto" }}>
                  <table class="data-table">
                    <thead>
                      <tr>
                        <th>Baris</th>
                        <For each={headers()}>{(h) => <th>{h}</th>}</For>
                        <th>Verdict</th>
                      </tr>
                    </thead>
                    <tbody>
                      <For each={rowsData()?.rows ?? []}>
                        {(row) => (
                          <tr>
                            <td class="num">{row.row_number}</td>
                            <For each={rowCells(fileTab(), row.payload).cells}>
                              {(c) => <td>{c}</td>}
                            </For>
                            <td>
                              <span
                                class={`chip ${
                                  row.verdict === "ACCEPTED"
                                    ? "chip-teal"
                                    : "chip-red"
                                }`}
                              >
                                {row.verdict === "ACCEPTED"
                                  ? "Diterima"
                                  : "Ditolak"}
                              </span>
                              <Show when={row.verdict === "REJECTED"}>
                                <div
                                  class="small muted"
                                  style={{ "margin-top": "4px" }}
                                >
                                  {row.error_code}: {row.error_message}
                                </div>
                              </Show>
                            </td>
                          </tr>
                        )}
                      </For>
                      <Show
                        when={
                          (rowsData()?.rows ?? []).length === 0 &&
                          !rowsLoading()
                        }
                      >
                        <tr>
                          <td colspan={headers().length + 2} class="muted">
                            Tidak ada baris pada file ini.
                          </td>
                        </tr>
                      </Show>
                    </tbody>
                  </table>
                </div>

                <Show when={rowsData()}>
                  {(d) => (
                    <Pagination
                      page={d().page}
                      totalPages={d().totalPages}
                      from={d().from}
                      to={d().to}
                      total={d().total}
                      noun="baris"
                      onPage={(p) => setPage(p)}
                    />
                  )}
                </Show>
              </div>
            </>
          )}
        </Show>
      </Show>
    </>
  );
}
