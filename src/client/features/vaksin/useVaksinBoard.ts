import { createEffect, createMemo, createSignal } from "solid-js";
import { api, unwrap } from "@client/api";
import type { Feedback } from "@client/components/FeedbackPopup";
import {
  childDisplayName,
  fmtDateOnly,
  IMMUNIZATION_STATUS_LABEL,
} from "@client/lib/format";

/**
 * Data daftar vaksinasi: daftar anak per antigen (GET /api/vaccinations,
 * difilter/dipaginasi server), chip terpilih + editor tanggal/tempatnya,
 * dan aksi ubah status dosis. Dipanggil sekali di VaksinView (komponen
 * utama); state-nya diteruskan ke subkomponen vaksin/ via props.
 */
export function useVaksinBoard() {
  const [children, setChildren] = createSignal<any[]>([]);
  const [pagination, setPagination] = createSignal<any>(null);
  const [totals, setTotals] = createSignal<any>(null);
  const [loading, setLoading] = createSignal(true);
  const [err, setErr] = createSignal("");
  const [feedback, setFeedback] = createSignal<Feedback | null>(null);
  const [query, setQuery] = createSignal("");
  const [filter, setFilter] = createSignal<"all" | "missed" | "incomplete">(
    "all",
  );
  const [page, setPage] = createSignal(1);
  const [perPage, setPerPage] = createSignal(10);
  const [onlyPending, setOnlyPending] = createSignal(true);
  const [selectedKey, setSelectedKey] = createSignal<string | null>(null);
  const [busyImm, setBusyImm] = createSignal<string | null>(null);
  const [vaxDetailId, setVaxDetailId] = createSignal<string | null>(null);
  const vaxDetail = () =>
    children().find((c) => c.id === vaxDetailId()) ?? null;
  // Editor chip terpilih: tanggal & tempat pemberian
  const [editorDate, setEditorDate] = createSignal("");
  const [editorPlace, setEditorPlace] = createSignal("");

  async function load() {
    setErr("");
    try {
      const res = await unwrap(
        (api.api as any).vaccinations.get({
          query: {
            page: page(),
            perPage: perPage(),
            q: query().trim() || undefined,
            filter: filter(),
          },
        }) as any,
      );
      setChildren(res.children ?? []);
      setPagination(res.pagination ?? null);
      setTotals(res.totals ?? null);
      if (res.pagination && res.pagination.page !== page())
        setPage(res.pagination.page);
    } catch (e: any) {
      setErr(e?.message ?? "Gagal memuat data vaksinasi.");
    } finally {
      setLoading(false);
    }
  }

  createEffect(() => {
    page();
    perPage();
    query();
    filter();
    load();
  });

  const selectedImm = createMemo(() => {
    const key = selectedKey();
    if (!key) return null;
    for (const c of children()) {
      const im = (c.immunizations ?? []).find(
        (i: any) => `${c.id}:${i.id}` === key,
      );
      if (im) return { child: c, imm: im };
    }
    return null;
  });

  // Field editor mengikuti chip yang sedang dipilih.
  createEffect(() => {
    const sel = selectedImm();
    setEditorDate(
      sel?.imm.date_given
        ? fmtDateOnly(sel.imm.date_given)
        : new Date().toISOString().slice(0, 10),
    );
    setEditorPlace(sel?.imm.place ?? "");
  });

  /** Tampilan saja: sembunyikan chip GIVEN saat mode "hanya yang belum" aktif. */
  const visibleImms = (c: any) =>
    (c.immunizations ?? []).filter(
      (im: any) => !onlyPending() || im.dose_status !== "GIVEN",
    );

  async function setStatus(
    child: any,
    im: any,
    doseStatus: string,
    dateGiven?: string,
    place?: string,
  ) {
    setBusyImm(im.id);
    try {
      await unwrap(
        (api.api as any)
          .children({ childId: child.id })
          .immunizations({ id: im.id })
          .status.post({
            dose_status: doseStatus,
            ...(doseStatus === "GIVEN"
              ? {
                  date_given: dateGiven?.trim() || undefined,
                  place: place?.trim() || undefined,
                }
              : {}),
          }) as any,
      );
      setFeedback({
        kind: "success",
        message: `Vaksin ${im.antigen} untuk ${childDisplayName(child)} diubah menjadi "${IMMUNIZATION_STATUS_LABEL[doseStatus]}".`,
        key: Date.now(),
      });
      await load();
      // Mode "hanya yang belum": chip yang baru jadi GIVEN langsung hilang dari grid.
      if (doseStatus === "GIVEN" && onlyPending()) setSelectedKey(null);
    } catch (e: any) {
      setFeedback({
        kind: "error",
        message: e?.message ?? "Gagal mengubah status vaksin.",
        key: Date.now(),
      });
    } finally {
      setBusyImm(null);
    }
  }

  return {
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
    page,
    setPage,
    perPage,
    setPerPage,
    onlyPending,
    setOnlyPending,
    selectedKey,
    setSelectedKey,
    busyImm,
    vaxDetailId,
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
  };
}
