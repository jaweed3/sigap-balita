import {
  createEffect,
  createSignal,
  onMount,
  type Accessor,
  type Setter,
} from "solid-js";
import { api, unwrap } from "@client/api";
import type { Feedback } from "@client/components/FeedbackPopup";
import {
  childDisplayName,
  IMMUNIZATION_STATUS_LABEL,
} from "@client/lib/format";

interface VaksinCatalogDeps {
  children: Accessor<any[]>;
  setFeedback: Setter<Feedback | null>;
  reload: () => Promise<void>;
}

/**
 * Katalog antigen posyandu + form catat vaksin baru: state kosongnya
 * di sini, dimuat dari GET /api/antigens, dan dipakai bersama oleh
 * form catat vaksin dan pengaturan katalog. Dipanggil sekali di
 * VaksinView; daftar anak, feedback, dan muat-ulang daftar dipinjam
 * dari useVaksinBoard via deps (bukan store global).
 */
export function useVaksinCatalog(deps: VaksinCatalogDeps) {
  const [busyCatalog, setBusyCatalog] = createSignal(false);
  // Katalog antigen posyandu + editornya (issue #2)
  const [catalog, setCatalog] = createSignal<string[]>([]);
  const [catalogCustom, setCatalogCustom] = createSignal(false);
  const [showCatalogEditor, setShowCatalogEditor] = createSignal(false);
  const [catalogDraft, setCatalogDraft] = createSignal<string[]>([]);
  const [newAntigen, setNewAntigen] = createSignal("");
  // Form catat vaksin baru (issue #2)
  const [showAddForm, setShowAddForm] = createSignal(false);
  const [addChildId, setAddChildId] = createSignal("");
  const [addAntigen, setAddAntigen] = createSignal("");
  const [addStatus, setAddStatus] = createSignal<"GIVEN" | "DUE" | "MISSED">(
    "GIVEN",
  );
  const [addDate, setAddDate] = createSignal(
    new Date().toISOString().slice(0, 10),
  );
  const [addDueDate, setAddDueDate] = createSignal("");
  const [addPlace, setAddPlace] = createSignal("");
  const [addingVaccine, setAddingVaccine] = createSignal(false);

  async function loadCatalog() {
    try {
      const res = await unwrap((api.api as any).antigens.get() as any);
      setCatalog(res.antigens ?? []);
      setCatalogCustom(res.is_custom ?? false);
      if (!addAntigen()) setAddAntigen((res.antigens ?? [])[0] ?? "");
    } catch {
      /* katalog gagal dimuat: form catat vaksin tetap bisa dibuka setelah retry halaman */
    }
  }
  onMount(() => void loadCatalog());

  // Anak terpilih form catat vaksin mengikuti halaman daftar berjalan.
  createEffect(() => {
    const list = deps.children();
    if (list.length > 0 && !list.some((c) => c.id === addChildId())) {
      setAddChildId(list[0].id);
    }
  });

  async function submitNewVaccine() {
    const childId = addChildId();
    const antigen = addAntigen();
    if (!childId) {
      deps.setFeedback({
        kind: "error",
        message:
          "Pilih anaknya dulu ya — cari lewat pencarian bila tidak ada di daftar.",
        key: Date.now(),
      });
      return;
    }
    if (!antigen) {
      deps.setFeedback({
        kind: "error",
        message: "Pilih jenis vaksinnya dulu ya.",
        key: Date.now(),
      });
      return;
    }
    setAddingVaccine(true);
    try {
      await unwrap(
        (api.api as any).children({ childId }).immunizations.post({
          antigen,
          dose_status: addStatus(),
          date_given:
            addStatus() === "GIVEN" ? addDate().trim() || undefined : null,
          due_date:
            addStatus() !== "GIVEN" ? addDueDate().trim() || null : null,
          place: addStatus() === "GIVEN" ? addPlace().trim() || null : null,
        }) as any,
      );
      const child = deps.children().find((c) => c.id === childId);
      deps.setFeedback({
        kind: "success",
        message: `Vaksin ${antigen} untuk ${child ? childDisplayName(child) : "anak itu"} tercatat sebagai "${IMMUNIZATION_STATUS_LABEL[addStatus()]}".`,
        key: Date.now(),
      });
      setShowAddForm(false);
      await deps.reload();
    } catch (e: any) {
      deps.setFeedback({
        kind: "error",
        message: e?.message ?? "Gagal mencatat vaksin baru.",
        key: Date.now(),
      });
    } finally {
      setAddingVaccine(false);
    }
  }

  function toggleCatalogEditor() {
    const next = !showCatalogEditor();
    setShowCatalogEditor(next);
    if (next) setCatalogDraft([...catalog()]);
  }

  function addCatalogDraft() {
    const name = newAntigen().trim().replace(/\s+/g, " ");
    if (name.length < 2) {
      deps.setFeedback({
        kind: "error",
        message: "Nama jenis vaksin minimal 2 karakter.",
        key: Date.now(),
      });
      return;
    }
    if (catalogDraft().some((a) => a.toLowerCase() === name.toLowerCase())) {
      deps.setFeedback({
        kind: "error",
        message: `Jenis vaksin "${name}" sudah ada di daftar.`,
        key: Date.now(),
      });
      return;
    }
    setCatalogDraft([...catalogDraft(), name]);
    setNewAntigen("");
  }

  async function saveCatalog() {
    setBusyCatalog(true);
    try {
      const res = await unwrap(
        (api.api as any).antigens.put({ antigens: catalogDraft() }) as any,
      );
      setCatalog(res.antigens ?? []);
      setCatalogCustom(true);
      if (!catalog().includes(addAntigen()))
        setAddAntigen((res.antigens ?? [])[0] ?? "");
      deps.setFeedback({
        kind: "success",
        message: `Daftar jenis vaksin posyandu disimpan (${(res.antigens ?? []).length} jenis).`,
        key: Date.now(),
      });
      setShowCatalogEditor(false);
    } catch (e: any) {
      deps.setFeedback({
        kind: "error",
        message: e?.message ?? "Gagal menyimpan daftar jenis vaksin.",
        key: Date.now(),
      });
    } finally {
      setBusyCatalog(false);
    }
  }

  return {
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
  };
}
