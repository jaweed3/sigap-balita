import { batch, Show } from "solid-js";
import VaccinationDetailModal from "@client/components/VaccinationDetailModal";
import LoadingOverlay from "@client/components/LoadingOverlay";
import { PanelLoading } from "@client/components/Alert";
import ErrorPage from "@client/components/ErrorPage";
import FeedbackPopup from "@client/components/FeedbackPopup";
import mascotSad from "@client/assets/mascot-sad.webp"; // sedih — gagal memuat data vaksin
import AntigenBoard from "@client/features/vaksin/antigenBoard";
import CatalogSettings from "@client/features/vaksin/catalogSettings";
import VaccineForm from "@client/features/vaksin/vaccineForm";
import VaccineToolbar from "@client/features/vaksin/vaccineToolbar";
import { useVaksinBoard } from "@client/features/vaksin/useVaksinBoard";
import { useVaksinCatalog } from "@client/features/vaksin/useVaksinCatalog";

/**
 * Halaman Vaksinasi — hanya soal vaksin: ubah status, catat dosis baru,
 * atur daftar jenis vaksin posyandu, dan detail vaksinasi per anak
 * (VaccinationDetailModal). Profil anak, WA ibu, dan rujukan adalah
 * concern halaman/modal lain — tidak dibuka dari sini. Data daftar
 * difilter/dipaginasi/dihitung server (GET /api/vaccinations).
 * State bersama (daftar, katalog, form) tinggal di komponen utama via
 * useVaksinBoard/useVaksinCatalog dan diteruskan ke subkomponen vaksin/
 * lewat props eksplisit.
 */
export default function VaksinView() {
  const {
    children,
    pagination,
    totals,
    loading,
    err,
    setErr,
    feedback,
    setFeedback,
    query,
    setQuery,
    filter,
    setFilter,
    setPage,
    perPage,
    setPerPage,
    onlyPending,
    setOnlyPending,
    selectedKey,
    setSelectedKey,
    busyImm,
    setVaxDetailId,
    vaxDetail,
    editorDate,
    setEditorDate,
    editorPlace,
    setEditorPlace,
    load,
    selectedImm,
    visibleImms,
    setStatus,
  } = useVaksinBoard();
  const {
    catalog,
    catalogCustom,
    showCatalogEditor,
    setShowCatalogEditor,
    catalogDraft,
    setCatalogDraft,
    newAntigen,
    setNewAntigen,
    busyCatalog,
    showAddForm,
    setShowAddForm,
    addChildId,
    setAddChildId,
    addAntigen,
    setAddAntigen,
    addStatus,
    setAddStatus,
    addDate,
    setAddDate,
    addDueDate,
    setAddDueDate,
    addPlace,
    setAddPlace,
    addingVaccine,
    toggleCatalogEditor,
    addCatalogDraft,
    saveCatalog,
    submitNewVaccine,
  } = useVaksinCatalog({
    children,
    setFeedback,
    reload: load,
  });

  return (
    <div>
      <LoadingOverlay show={loading() && children().length === 0} />
      <PanelLoading
        show={busyImm() !== null || (loading() && children().length > 0)}
        message={
          busyImm() ? "Sebentar ya, lagi disimpan…" : "Memperbarui daftar…"
        }
      />
      <FeedbackPopup feedback={feedback()} onClose={() => setFeedback(null)} />
      {/* Gagal muat pertama (belum ada data): overlay ErrorPage custom.
          Banner merah hanya untuk refresh gagal saat data sudah tampil. */}
      <Show when={err() && children().length === 0 && !loading()}>
        <ErrorPage embedded detail={err()} onRetry={() => load()} />
      </Show>
      <Show when={err() && children().length > 0}>
        <div class="alert alert-err" role="alert">
          <img
            src={mascotSad}
            alt=""
            class="alert-mascot"
            width="38"
            height="38"
          />
          <span>{err()}</span>
          <button
            type="button"
            class="btn btn-outline btn-sm"
            onClick={() => load()}
          >
            Coba lagi
          </button>
          <button
            type="button"
            aria-label="Tutup pesan"
            class="alert-close"
            onClick={() => setErr("")}
          >
            ×
          </button>
        </div>
      </Show>

      <VaccineToolbar
        query={query()}
        onQueryChange={(value) =>
          batch(() => {
            setQuery(value);
            setPage(1);
          })
        }
        paginationTotal={pagination()?.total ?? 0}
        totalsAll={totals()?.all ?? 0}
        totalsWithMissed={totals()?.with_missed ?? 0}
        totalsIncomplete={totals()?.incomplete ?? 0}
        pendingCount={
          (totals()?.immunization.missed ?? 0) +
          (totals()?.immunization.due ?? 0)
        }
        filter={filter()}
        onFilterChange={(next) =>
          batch(() => {
            setFilter(next);
            setPage(1);
          })
        }
        onlyPending={onlyPending()}
        onToggleOnlyPending={() => setOnlyPending(!onlyPending())}
        onToggleAddForm={() => setShowAddForm(!showAddForm())}
        onToggleCatalogEditor={toggleCatalogEditor}
        catalogCustom={catalogCustom()}
      />

      <Show when={showAddForm()}>
        <VaccineForm
          childList={children()}
          catalog={catalog()}
          addChildId={addChildId()}
          onAddChildIdChange={(value) => setAddChildId(value)}
          addAntigen={addAntigen()}
          onAddAntigenChange={(value) => setAddAntigen(value)}
          addStatus={addStatus()}
          onAddStatusChange={(value) => setAddStatus(value)}
          addPlace={addPlace()}
          onAddPlaceChange={(value) => setAddPlace(value)}
          addDate={addDate()}
          onAddDateChange={(value) => setAddDate(value)}
          addDueDate={addDueDate()}
          onAddDueDateChange={(value) => setAddDueDate(value)}
          addingVaccine={addingVaccine()}
          onClose={() => setShowAddForm(false)}
          onSubmit={() => void submitNewVaccine()}
        />
      </Show>

      <Show when={showCatalogEditor()}>
        <CatalogSettings
          catalogDraft={catalogDraft()}
          onCatalogDraftChange={(value) => setCatalogDraft(value)}
          newAntigen={newAntigen()}
          onNewAntigenChange={(value) => setNewAntigen(value)}
          busyCatalog={busyCatalog()}
          onAddDraft={addCatalogDraft}
          onSaveCatalog={() => void saveCatalog()}
          onClose={() => setShowCatalogEditor(false)}
        />
      </Show>

      <AntigenBoard
        loading={loading()}
        childList={children()}
        visibleImms={visibleImms}
        selectedKey={selectedKey()}
        onSelectImm={(child, imm) => setSelectedKey(`${child.id}:${imm.id}`)}
        selectedImm={selectedImm()}
        editorDate={editorDate()}
        onEditorDateChange={(value) => setEditorDate(value)}
        editorPlace={editorPlace()}
        onEditorPlaceChange={(value) => setEditorPlace(value)}
        busyImmId={busyImm()}
        onSetStatus={(child, imm, status, date, place) =>
          void setStatus(child, imm, status, date, place)
        }
        onOpenDetail={(child) => setVaxDetailId(child.id)}
        perPage={perPage()}
        onPerPageChange={(value) =>
          batch(() => {
            setPerPage(value);
            setPage(1);
          })
        }
        pagination={pagination()}
        onPageChange={(pg) => setPage(pg)}
        onResetFilters={() =>
          batch(() => {
            setQuery("");
            setFilter("all");
            setOnlyPending(false);
            setPage(1);
          })
        }
      />

      <Show when={vaxDetail()} keyed>
        {(c) => (
          <VaccinationDetailModal
            child={c}
            busyImmId={busyImm()}
            onClose={() => setVaxDetailId(null)}
            onSetStatus={(child, imm, status, date, place) =>
              void setStatus(child, imm, status, date, place)
            }
          />
        )}
      </Show>
    </div>
  );
}
