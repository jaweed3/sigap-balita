import { createEffect, createSignal, onMount, Show } from "solid-js";
import {
  bidanApi,
  type ImportRowsResult,
  type ImportRunDetail,
} from "@client/api";
import ErrorPage from "@client/components/ErrorPage";
import { PanelLoading } from "@client/components/Alert";
import type { ActFn } from "@client/features/bidan/shared/types";
import {
  PER_PAGE,
  rowCells,
  type FileTab,
} from "@client/features/bidan/import/validationTables";
import ValidationStatusPanels from "@client/features/bidan/import/ValidationStatusPanels";
import ValidationTabs from "@client/features/bidan/import/ValidationTabs";
import ValidationTable from "@client/features/bidan/import/ValidationTable";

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
  const [onlyProblems, setOnlyProblems] = createSignal(true);
  const [rowsData, setRowsData] = createSignal<ImportRowsResult | null>(null);
  const [rowsLoading, setRowsLoading] = createSignal(false);
  const [editingId, setEditingId] = createSignal<string | null>(null);
  const [editDraft, setEditDraft] = createSignal<Record<string, string>>({});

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

  const rejectedCount = () =>
    detailSig()?.importRun.files.find((f) => f.file === fileTab())?.rejected ??
    0;
  const filterProblems = () => onlyProblems() && rejectedCount() > 0;

  function loadRows() {
    const run = detailSig()?.importRun;
    if (!run) return;
    setRowsLoading(true);
    void bidanApi
      .importRows(
        run.id,
        fileTab(),
        page(),
        PER_PAGE,
        filterProblems() ? "REJECTED" : undefined,
      )
      .then(setRowsData)
      .catch((e: unknown) =>
        setLoadError(
          e instanceof Error ? e.message : "Baris validasi belum bisa dimuat.",
        ),
      )
      .finally(() => setRowsLoading(false));
  }

  createEffect(() => {
    // Dependensi reactif: impor aktif, tab file, dan halaman.
    detailSig()?.importRun;
    fileTab();
    page();
    onlyProblems();
    loadRows();
  });

  function startEdit(rowId: string, payload: Record<string, string>) {
    setEditingId(rowId);
    const draft: Record<string, string> = {};
    for (const [k, v] of Object.entries(payload)) draft[k] = String(v ?? "");
    setEditDraft(draft);
  }

  function saveEdit(rowId: string) {
    const d = detailSig();
    if (!d) return;
    void act(async () => {
      const next = await bidanApi.fixImportRow(
        d.importRun.id,
        rowId,
        editDraft(),
      );
      setDetailSig(next);
      return next;
    }, "Baris diperbaiki — periksa verdict terbarunya di tabel.").then(() => {
      setEditingId(null);
      loadRows();
    });
  }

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
  const headers = () => rowCells(fileTab(), {}).headers;

  return (
    <>
      <PanelLoading show={rowsLoading()} message="Memuat baris validasi…" />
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
              <ValidationStatusPanels
                run={r()}
                blocked={detailSig()?.validation.blocked}
                blockReason={detailSig()?.validation.reason}
                confirmed={confirmed()}
                onBackImport={props.onBackImport}
                onOpenAgent={props.onOpenAgent}
                onConfirm={confirm}
              />

              <div class="panel">
                <ValidationTabs
                  importRunId={r().id}
                  fileTab={fileTab()}
                  files={r().files}
                  onTabChange={(file) => {
                    setFileTab(file);
                    setPage(1);
                  }}
                />

                <Show when={rejectedCount() > 0}>
                  <div class="impor-filter-row">
                    <label>
                      <input
                        type="checkbox"
                        checked={filterProblems()}
                        onChange={(e) => {
                          setOnlyProblems(e.currentTarget.checked);
                          setPage(1);
                        }}
                      />{" "}
                      Hanya tampilkan baris yang perlu diperbaiki
                    </label>
                    <span class="small muted">
                      {filterProblems()
                        ? `${rejectedCount()} baris ditolak · Tampilkan semua (${rowsData()?.total ?? 0} baris)`
                        : `Menampilkan semua · ${rejectedCount()} baris perlu diperbaiki`}
                    </span>
                  </div>
                </Show>

                <ValidationTable
                  fileTab={fileTab()}
                  headers={headers()}
                  rows={rowsData()?.rows ?? []}
                  rowsData={rowsData()}
                  rowsLoading={rowsLoading()}
                  editingId={editingId()}
                  editDraft={editDraft()}
                  confirmed={confirmed()}
                  onStartEdit={startEdit}
                  onFieldChange={(key, value) =>
                    setEditDraft({ ...editDraft(), [key]: value })
                  }
                  onSaveEdit={saveEdit}
                  onCancelEdit={() => setEditingId(null)}
                  onPage={(p) => setPage(p)}
                />
              </div>
            </>
          )}
        </Show>
      </Show>
    </>
  );
}
