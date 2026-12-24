import { batch, createEffect, createSignal, onMount, Show } from "solid-js";
import { api, bidanApi, unwrap, type ChildDetail } from "@client/api";
import LoadingOverlay from "@client/components/LoadingOverlay";
import { PanelLoading } from "@client/components/Alert";
import FeedbackPopup, { type Feedback } from "@client/components/FeedbackPopup";
import IbuMonitorAlerts from "@client/features/ibu-monitor/IbuMonitorAlerts";
import IbuSearchBar from "@client/features/ibu-monitor/IbuSearchBar";
import IbuChildList from "@client/features/ibu-monitor/IbuChildList";
import IbuMonitorModals from "@client/features/ibu-monitor/IbuMonitorModals";
import { useIbuMutations } from "@client/features/ibu-monitor/useIbuMutations";

/**
 * Container Data Ibu & Balita.
 * Kepemilikan data ada di server: pencarian/filter/pagination/penilaian
 * semua dilakukan endpoint GET /api/children (query params).
 * View ini hanya menyimpan state UI (query, halaman, modal terbuka)
 * dan me-render DTO yang dikembalikan server.
 */
export default function IbuMonitorView(props: {
  puskesmasName?: string | null;
  onOpenReferrals?: () => void;
  onOpenVaccines?: () => void;
  onDataChanged?: () => void;
}) {
  const [children, setChildren] = createSignal<any[]>([]);
  const [pagination, setPagination] = createSignal<any>(null);
  const [totals, setTotals] = createSignal<any>({
    all: 0,
    attention: 0,
    ok: 0,
  });
  const [loading, setLoading] = createSignal(true);
  const [err, setErr] = createSignal("");
  const [feedback, setFeedback] = createSignal<Feedback | null>(null);
  const [query, setQuery] = createSignal("");
  const [statusFilter, setStatusFilter] = createSignal<
    "all" | "attention" | "ok"
  >("all");
  const [page, setPage] = createSignal(1);
  const [perPage] = createSignal(15);
  const [detailId, setDetailId] = createSignal<string | null>(null);
  const [showAdd, setShowAdd] = createSignal(false);
  const [busyRef, setBusyRef] = createSignal(false);

  async function load() {
    setErr("");
    try {
      const res = await unwrap(
        (api.api as any).children.get({
          query: {
            page: page(),
            perPage: perPage(),
            q: query().trim() || undefined,
            status: statusFilter(),
          },
        }) as any,
      );
      setChildren(res.children ?? []);
      setPagination(res.pagination ?? null);
      setTotals(res.totals ?? { all: 0, attention: 0, ok: 0 });
      if (res.pagination && res.pagination.page !== page())
        setPage(res.pagination.page);
      // Mutasi dari modal detail memanggil load() untuk me-refresh list;
      // modal yang sedang terbuka ikut dimuat ulang dari endpoint detail.
      const openId = detailId();
      if (openId) void fetchDetail(openId);
    } catch (e: any) {
      setErr(e?.message ?? "Gagal memuat data ibu dan balita.");
    } finally {
      setLoading(false);
    }
  }

  createEffect(() => {
    // Satu-satunya pemicu fetch: perubahan state UI di atas.
    page();
    perPage();
    query();
    statusFilter();
    load();
  });

  // Detail modal dimuat dari endpoint detail khusus (list sekarang
  // ramping); seq-guard meniru pola brief kader agar respons basi tidak
  // menimpa pilihan terakhir.
  const [detailData, setDetailData] = createSignal<ChildDetail | null>(null);
  let detailSeq = 0;
  async function fetchDetail(id: string) {
    const seq = ++detailSeq;
    try {
      const d = await bidanApi.childDetail(id);
      if (seq === detailSeq) setDetailData(d);
    } catch (e: any) {
      if (seq === detailSeq) {
        setDetailData(null);
        setFeedback({
          kind: "error",
          message: e?.message ?? "Detail balita gagal dimuat.",
          key: Date.now(),
        });
      }
    }
  }
  createEffect(() => {
    const id = detailId();
    if (id) void fetchDetail(id);
    else {
      detailSeq++;
      setDetailData(null);
    }
  });
  const detail = () => detailData();

  // Deep-link dari Mode Agen: popup balita menyimpan DTO anak di
  // sessionStorage ("sigap_open_child") lalu berpindah ke halaman ini;
  // sesudah muat pertama, anak itu dibuka detailnya langsung (disisipkan
  // ke daftar bila belum ada di halaman pertama hasil).
  const [pendingChild, setPendingChild] = createSignal<any | null>(null);
  onMount(() => {
    try {
      const raw = sessionStorage.getItem("sigap_open_child");
      if (raw) {
        sessionStorage.removeItem("sigap_open_child");
        const parsed = JSON.parse(raw);
        if (parsed?.id) setPendingChild(parsed);
      }
    } catch {
      // Handoff rusak/tiada — halaman tetap jalan seperti biasa.
    }
  });
  createEffect(() => {
    const p = pendingChild();
    if (!p || loading()) return;
    setChildren((prev) =>
      prev.some((c) => c.id === p.id) ? prev : [p, ...prev],
    );
    setDetailId(p.id);
    setPendingChild(null);
  });

  const {
    createReferral,
    saveProfile,
    saveMotherPhone,
    sendRegisterInvite,
    decideRegisterUpdate,
    createChild,
    sendNewWaInvite,
    fetchWaDraft,
  } = useIbuMutations({
    setBusyRef,
    setFeedback,
    setShowAdd,
    load,
    onDataChanged: props.onDataChanged,
  });

  return (
    <div>
      <LoadingOverlay show={loading() && children().length === 0} />
      <PanelLoading
        show={busyRef() || (loading() && children().length > 0)}
        message={
          busyRef()
            ? "Sebentar ya, lagi dibuatkan rujukan…"
            : "Memperbarui daftar…"
        }
      />
      <FeedbackPopup feedback={feedback()} onClose={() => setFeedback(null)} />
      {/* Gagal muat pertama (belum ada data): overlay ErrorPage custom.
          Banner merah hanya untuk refresh gagal saat data sudah tampil. */}
      <IbuMonitorAlerts
        err={err()}
        hasChildren={children().length > 0}
        loading={loading()}
        onRetry={() => load()}
        onDismiss={() => setErr("")}
      />

      <IbuSearchBar
        query={query()}
        statusFilter={statusFilter()}
        totals={totals()}
        onQueryChange={(value) =>
          batch(() => {
            setQuery(value);
            setPage(1);
          })
        }
        onStatusFilterChange={(value) =>
          batch(() => {
            setStatusFilter(value);
            setPage(1);
          })
        }
        onAdd={() => setShowAdd(true)}
      />

      <Show when={!loading()} fallback={<div aria-hidden="true" />}>
        <IbuChildList
          children={children()}
          pagination={pagination()}
          onOpen={(id) => setDetailId(id)}
          onPage={(pg) => setPage(pg)}
          onResetFilters={() =>
            batch(() => {
              setQuery("");
              setStatusFilter("all");
              setPage(1);
            })
          }
        />
      </Show>

      <IbuMonitorModals
        detail={detail()}
        puskesmasName={props.puskesmasName}
        busyRef={busyRef()}
        showAdd={showAdd()}
        onCloseDetail={() => setDetailId(null)}
        onCreateReferral={createReferral}
        onSaveMotherPhone={saveMotherPhone}
        onSaveProfile={saveProfile}
        onSendRegisterInvite={sendRegisterInvite}
        onDecideRegisterUpdate={decideRegisterUpdate}
        onOpenReferrals={props.onOpenReferrals}
        onOpenVaccines={props.onOpenVaccines}
        onCloseAdd={() => setShowAdd(false)}
        onCreate={createChild}
        onSendWaInvite={sendNewWaInvite}
        onFetchWaDraft={fetchWaDraft}
      />
    </div>
  );
}
