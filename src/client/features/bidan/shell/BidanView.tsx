import {
  createEffect,
  createMemo,
  createSignal,
  onCleanup,
  onMount,
  Show,
} from "solid-js";
import Sidebar from "@client/components/Sidebar";
import {
  loadSidebarCollapsed,
  saveSidebarCollapsed,
} from "@client/lib/sidebarPreference";
import OnboardingFlow from "@client/components/OnboardingFlow";
import LoadingOverlay from "@client/components/LoadingOverlay";
import { PanelLoading } from "@client/components/Alert";
import ErrorPage from "@client/components/ErrorPage";
import FeedbackPopup from "@client/components/FeedbackPopup";
import WorkReminder from "@client/components/WorkReminder";
import type { PublicUser } from "@shared/types";
import { useOnboarding } from "@client/lib/useOnboarding";
import { titleForAppPage } from "@client/lib/documentTitle";
import {
  countTasks,
  filterTasks,
  pageTitleFor,
} from "@client/features/bidan/shared/selectors";
import { useBidanData } from "@client/features/bidan/shared/useBidanData";
import { useHashPageTab } from "@client/features/bidan/shared/useHashPageTab";
import type { PageTab, QueueFilter } from "@client/features/bidan/shared/types";
import BidanPageHeader from "@client/features/bidan/shell/BidanPageHeader";
import BidanPages from "@client/features/bidan/shell/BidanPages";
import { buildBidanNavItems } from "@client/features/bidan/shell/buildNavItems";
import VisitsPanel from "@client/features/bidan/shell/VisitsPanel";

/**
 * Dashboard bidan: container state bersama (data, aksi, popup detail)
 * dan peralihan halaman. Isi tiap halaman ada di folder bidan/.
 */
export default function BidanView(props: {
  user: PublicUser;
  onLogout: () => void;
}) {
  const {
    data,
    evalData,
    err,
    feedback,
    busy,
    setTick,
    setErr,
    setFeedback,
    postponing,
    setPostponing,
    reason,
    setReason,
    confirmClose,
    setConfirmClose,
    confirmReset,
    setConfirmReset,
    act,
  } = useBidanData();
  const { page, goToPage, param } = useHashPageTab();

  const [filter, setFilter] = createSignal<QueueFilter>("all");
  const [query, setQuery] = createSignal("");
  // Sidebar default terbuka (label/badge/demo terlihat); pilihan lipat
  // pengguna diingat per peran (UNIDA-502).
  const [sidebarCollapsed, setSidebarCollapsed] = createSignal(
    loadSidebarCollapsed("BIDAN"),
  );
  const toggleSidebar = () => {
    setSidebarCollapsed((c) => {
      saveSidebarCollapsed("BIDAN", !c);
      return !c;
    });
  };
  const [detailTaskId, setDetailTaskId] = createSignal<string | null>(null);
  const [approveTaskId, setApproveTaskId] = createSignal<string | null>(null);
  const {
    show: showOnboarding,
    reopened: reopenedOnboarding,
    close: closeOnboarding,
    reopen: reopenOnboarding,
  } = useOnboarding("sigap_onboarded_bidan_v3", props.user.id);

  function closeDetail() {
    setDetailTaskId(null);
    setPostponing(null);
  }

  function requestPostpone(task: any) {
    setDetailTaskId(task.id);
    setPostponing(task.id);
    setReason("");
  }

  /** Setujui selalu lewat popup konfirmasi (approve + kirim dalam satu paket). */
  function requestApprove(task: any) {
    setDetailTaskId(null);
    setPostponing(null);
    setApproveTaskId(task.id);
  }

  // Shortcut Esc untuk menutup popup detail kunjungan
  onMount(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (approveTaskId()) setApproveTaskId(null);
      else if (detailTaskId()) closeDetail();
    };
    window.addEventListener("keydown", onKey);
    onCleanup(() => window.removeEventListener("keydown", onKey));
  });

  const tasks = () => (data()?.tasks ?? []) as any[];
  const detailTask = createMemo(
    () => tasks().find((t) => t.id === detailTaskId()) ?? null,
  );
  const approveTask = createMemo(
    () => tasks().find((t) => t.id === approveTaskId()) ?? null,
  );
  const referrals = () => (data()?.referrals ?? []) as any[];
  // Daftar pesan WA tidak lagi menumpang /summary — badge cukup angkanya.
  const waAttentionCount = () => (data()?.wa_attention_count ?? 0) as number;

  const counts = createMemo(() => countTasks(tasks()));

  const navItems = createMemo(() =>
    buildBidanNavItems({
      counts: counts(),
      summaryS: data()?.children_total ?? data()?.summary?.S,
      missedVaccines: data()?.immunization_totals?.children_with_missed,
      referralsLength: referrals().length,
      referralPending: data()?.referral_counts?.pending ?? 0,
      waAttentionCount: waAttentionCount(),
    }),
  );

  const filteredTasks = createMemo(() =>
    filterTasks(tasks(), filter(), query()),
  );

  const puskesmasName = () => data()?.posyandu?.puskesmas_name ?? "Puskesmas";

  const pageTitle = () =>
    pageTitleFor(page(), data()?.cycle?.period_label ?? undefined);

  createEffect(() => {
    document.title = titleForAppPage({
      pageTitle: pageTitle(),
      posyanduName: data()?.posyandu?.name,
      isDemo: props.user.is_demo,
    });
  });

  const pageSubtitle = () =>
    page() === "agent"
      ? "Jalankan analisis cepat dari data kunjungan untuk menemukan anak yang perlu perhatian lebih."
      : page() === "eval"
        ? "Evaluasi hasil kunjungan dan tindak lanjut anak balita."
        : page() === "import"
          ? "Masukkan data register bulanan untuk diproses oleh Pindaian Agen."
          : undefined;

  const pageTitleIcon = () =>
    page() === "eval" ? "▥" : page() === "import" ? "↓" : undefined;

  return (
    <Show
      when={!showOnboarding()}
      fallback={
        <OnboardingFlow
          role="BIDAN"
          canClose={reopenedOnboarding()}
          onFinish={closeOnboarding}
        />
      }
    >
      <div class={`app-shell ${sidebarCollapsed() ? "collapsed" : ""}`}>
        {/* Overlay penuh hanya muat awal; aksi kecil cukup indikator panel. */}
        <LoadingOverlay show={!data() && !err()} />
        <FeedbackPopup
          feedback={feedback()}
          onClose={() => setFeedback(null)}
        />
        <WorkReminder />
        <Sidebar
          user={props.user}
          items={navItems()}
          activeId={page()}
          collapsed={sidebarCollapsed()}
          onToggleCollapse={toggleSidebar}
          onSelect={(id) => goToPage(id as PageTab)}
          onLogout={props.onLogout}
        />

        <main class="main-area" aria-busy={busy()}>
          <PanelLoading show={busy() && !!data()} />
          <BidanPageHeader
            title={pageTitle()}
            periodLabel={
              page() === "visits" || page() === "agent"
                ? data()?.cycle?.period_label
                : undefined
            }
            subtitle={pageSubtitle()}
            titleIcon={pageTitleIcon()}
          />

          <Show
            when={data()}
            fallback={
              <Show when={err()} fallback={<div aria-hidden="true" />}>
                {(e) => (
                  <ErrorPage
                    embedded
                    detail={e()}
                    onRetry={() => {
                      setErr("");
                      setTick((n) => n + 1);
                    }}
                  />
                )}
              </Show>
            }
          >
            {(d) => (
              <>
                <Show when={page() === "visits"}>
                  <VisitsPanel
                    data={d()}
                    counts={counts()}
                    filteredTasks={filteredTasks()}
                    filter={filter()}
                    query={query()}
                    busy={busy()}
                    act={act}
                    onFilterChange={(next) => setFilter(next)}
                    onQueryChange={(value) => setQuery(value)}
                    onOpenTask={(taskId) => setDetailTaskId(taskId)}
                    onPostponeRequest={requestPostpone}
                    onApproveRequest={requestApprove}
                    onOpenSettings={() => goToPage("settings")}
                    detailTask={detailTask()}
                    approveTask={approveTask()}
                    kaders={(d().kaders ?? []) as any}
                    postponing={postponing()}
                    reason={reason()}
                    onCloseDetail={closeDetail}
                    onStartPostpone={(taskId) => {
                      setPostponing(taskId);
                      setReason("");
                    }}
                    onReasonChange={(value) => setReason(value)}
                    onCloseApprove={() => setApproveTaskId(null)}
                  />
                </Show>

                <BidanPages
                  page={page()}
                  data={d()}
                  evalData={evalData()}
                  busy={busy()}
                  act={act}
                  referrals={referrals()}
                  puskesmasName={puskesmasName()}
                  confirmClose={confirmClose()}
                  confirmReset={confirmReset()}
                  onConfirmCloseChange={(value) => setConfirmClose(value)}
                  onConfirmResetChange={(value) => setConfirmReset(value)}
                  onOpenTask={(taskId) => {
                    goToPage("visits");
                    setDetailTaskId(taskId);
                  }}
                  onOpenReferrals={() => goToPage("referrals")}
                  onOpenVaccines={() => goToPage("vaksin")}
                  onDataChanged={() => setTick((n) => n + 1)}
                  importRunId={param() || undefined}
                  onValidated={(id) => goToPage("import-validation", id)}
                  onBackImport={() => goToPage("import")}
                  onOpenAgent={() => goToPage("agent")}
                  onApproveRequest={requestApprove}
                  onReplayTour={reopenOnboarding}
                  user={props.user}
                  onLogout={props.onLogout}
                />
              </>
            )}
          </Show>
        </main>
      </div>
    </Show>
  );
}
