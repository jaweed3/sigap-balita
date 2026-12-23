import { createEffect, createMemo, createSignal, Show } from "solid-js";
import Sidebar from "../components/Sidebar";
import {
  loadSidebarCollapsed,
  saveSidebarCollapsed,
} from "../lib/sidebarPreference";
import OnboardingFlow from "../components/OnboardingFlow";
import LoadingOverlay from "../components/LoadingOverlay";
import { PanelLoading } from "../components/Alert";
import FeedbackPopup from "../components/FeedbackPopup";
import WorkReminder from "../components/WorkReminder";
import { useOnboarding } from "../lib/useOnboarding";
import type {
  AbsenceReasonCode,
  OutcomeCode,
  PublicUser,
} from "../../shared/types";
import { summarizeKaderTasks } from "../../shared/kaderSummary";
import HelpPage from "./panduan/HelpPage";
import KaderWilayahPage from "./kader/KaderWilayahPage";
import KaderHistoryPage from "./kader/KaderHistoryPage";
import KaderSettingsPage from "./kader/KaderSettingsPage";
import { useKaderData } from "./kader/useKaderData";
import type { KaderStatusFilter } from "./kader/selectors";
import { PAGE_TITLES, type KaderPage } from "./kaderView/pageTitles";
import { useKaderHashPage } from "./kaderView/useKaderHashPage";
import { titleForAppPage } from "../lib/documentTitle";
import { buildKaderNavItems } from "./kaderView/buildKaderNavItems";
import { useKaderActions } from "./kaderView/useKaderActions";
import KaderTodayPage from "./kaderView/KaderTodayPage";
import KaderHeader from "./kaderView/KaderHeader";
/** Dashboard kader: container tipis (data useKaderData, aksi useKaderActions, halaman kader/ & kaderView/). */
export default function KaderView(props: {
  user: PublicUser;
  onLogout: () => void;
}) {
  const {
    summary,
    tasks,
    brief,
    briefLoading,
    wilayah,
    historyTasks,
    historyLoaded,
    err,
    setErr,
    feedback,
    setFeedback,
    busy,
    loading,
    setLoading,
    dataSource,
    lastSync,
    offlineStale,
    online,
    queueCount,
    reloadToday,
    loadBrief,
    loadWilayah,
    loadHistory,
    flushQueue,
    runQueued,
    run,
    applyLocalTaskPatch,
  } = useKaderData(props.user);

  const { page, setPage } = useKaderHashPage();
  const [selectedId, setSelectedId] = createSignal<string | null>(null);
  const [mobilePane, setMobilePane] = createSignal<"list" | "detail">("list");
  const [statusFilter, setStatusFilter] =
    createSignal<KaderStatusFilter>("all");
  const [rtFilter, setRtFilter] = createSignal<string>("ALL");
  const [query, setQuery] = createSignal("");
  const [showOutcomeForm, setShowOutcomeForm] = createSignal(false);
  const [outcome, setOutcome] = createSignal<OutcomeCode>(
    "VISITED_BRING_CHILD",
  );
  const [notes, setNotes] = createSignal("");
  const [absenceReason, setAbsenceReason] = createSignal<
    AbsenceReasonCode | ""
  >("");
  const [promisedDate, setPromisedDate] = createSignal("");
  const [dangerConfirmed, setDangerConfirmed] = createSignal(false);
  const [mutationId, setMutationId] = createSignal<string>(crypto.randomUUID());
  // Sidebar default terbuka (label/badge/demo terlihat); pilihan lipat
  // pengguna diingat per peran (UNIDA-502).
  const [sidebarCollapsed, setSidebarCollapsed] = createSignal(
    loadSidebarCollapsed("KADER"),
  );
  const toggleSidebar = () => {
    setSidebarCollapsed((c) => {
      saveSidebarCollapsed("KADER", !c);
      return !c;
    });
  };
  const {
    show: showOnboarding,
    reopened: reopenedOnboarding,
    close: closeOnboarding,
    reopen: reopenOnboarding,
  } = useOnboarding("sigap_onboarded_kader_v4", props.user.id);

  const selected = createMemo(
    () => tasks().find((t) => t.id === selectedId()) ?? null,
  );
  const counts = createMemo(() =>
    summarizeKaderTasks(tasks(), summary()?.assignment_rts ?? []),
  );

  const navItems = createMemo(() =>
    buildKaderNavItems({
      counts: counts(),
      wilayahAttention:
        wilayah()?.totals?.attention ?? summary()?.assignment_rts?.length ?? 0,
      historyBadge: historyLoaded() ? historyTasks().length : undefined,
    }),
  );

  const {
    init,
    goPage,
    openTask,
    refreshKeepingSelection,
    startVisit,
    saveOutcome,
    saveMotherPhone,
    sendParentMessage,
    syncNow,
  } = useKaderActions({
    selected,
    tasks,
    selectedId,
    setSelectedId,
    setShowOutcomeForm,
    setMobilePane,
    outcome,
    notes,
    absenceReason,
    promisedDate,
    dangerConfirmed,
    setOutcome,
    setNotes,
    setAbsenceReason,
    setPromisedDate,
    setDangerConfirmed,
    mutationId,
    setMutationId,
    queueCount,
    offline: () => !online(),
    applyLocalTaskPatch,
    wilayah,
    historyLoaded,
    setPage,
    setFeedback,
    reloadToday,
    loadBrief,
    loadWilayah,
    loadHistory,
    flushQueue,
    runQueued,
    run,
  });

  createEffect(() => {
    document.title = titleForAppPage({
      pageTitle: PAGE_TITLES[page()],
      posyanduName: summary()?.posyandu?.name,
      isDemo: props.user.is_demo,
    });
  });

  // Mendarat dari hash/back: halaman malas tetap dimuat seperti via menu.
  createEffect(() => {
    if (page() === "wilayah" && !wilayah()) loadWilayah({});
    if (page() === "riwayat" && !historyLoaded()) loadHistory();
  });

  function retryToday() {
    setErr("");
    setLoading(true);
    init();
  }
  return (
    <Show
      when={!showOnboarding()}
      fallback={
        <OnboardingFlow
          role="KADER"
          canClose={reopenedOnboarding()}
          onFinish={closeOnboarding}
        />
      }
    >
      <div class={`app-shell ${sidebarCollapsed() ? "collapsed" : ""}`}>
        <LoadingOverlay show={loading() && tasks().length === 0} />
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
          onSelect={(id) => goPage(id as KaderPage)}
          onLogout={props.onLogout}
        />

        <main class="main-area" aria-busy={busy() || loading()}>
          <PanelLoading show={busy()} />
          <KaderHeader
            page={page()}
            cycleLabel={
              page() === "hari"
                ? (summary()?.cycle?.period_label ?? null)
                : null
            }
            dataSource={dataSource()}
            lastSync={lastSync()}
            offlineStale={offlineStale()}
            queueCount={queueCount()}
            busy={busy()}
            doneCount={counts().counts.done}
            totalCount={counts().counts.total}
            onRetryToday={retryToday}
            onSyncNow={syncNow}
          />

          <Show when={page() === "wilayah"}>
            <KaderWilayahPage
              data={wilayah()}
              busy={busy()}
              onSearch={(q) => loadWilayah(q)}
            />
          </Show>
          <Show when={page() === "riwayat"}>
            <KaderHistoryPage tasks={historyTasks()} loaded={historyLoaded()} />
          </Show>
          <Show when={page() === "panduan"}>
            <HelpPage role="KADER" onReplayTour={reopenOnboarding} />
          </Show>
          <Show when={page() === "pengaturan"}>
            <KaderSettingsPage
              user={props.user}
              summary={summary()}
              onHelp={() => goPage("panduan")}
              onLogout={props.onLogout}
            />
          </Show>

          <Show when={page() === "hari"}>
            <KaderTodayPage
              err={err()}
              tasks={tasks()}
              loading={loading()}
              counts={counts()}
              assignmentRts={summary()?.assignment_rts ?? []}
              statusFilter={statusFilter()}
              rtFilter={rtFilter()}
              query={query()}
              mobilePane={mobilePane()}
              selectedTask={selected()}
              selectedId={selectedId()}
              brief={brief()}
              briefLoading={briefLoading()}
              busy={busy()}
              showOutcomeForm={showOutcomeForm()}
              outcome={outcome()}
              notes={notes()}
              absenceReason={absenceReason()}
              promisedDate={promisedDate()}
              dangerConfirmed={dangerConfirmed()}
              onRetry={retryToday}
              onClearError={() => setErr("")}
              onStatusFilterChange={setStatusFilter}
              onQueryChange={setQuery}
              onRtFilterChange={setRtFilter}
              onResetFilters={() => {
                setStatusFilter("all");
                setQuery("");
                setRtFilter("ALL");
              }}
              onRefresh={refreshKeepingSelection}
              onOpenTask={openTask}
              onBackToList={() => setMobilePane("list")}
              onStartVisit={startVisit}
              onShowOutcomeForm={() => {
                setShowOutcomeForm(true);
                if (!mutationId()) setMutationId(crypto.randomUUID());
              }}
              onOutcomeChange={(code) => {
                setOutcome(code);
                setDangerConfirmed(false);
              }}
              onNotesChange={setNotes}
              onAbsenceReasonChange={setAbsenceReason}
              onPromisedDateChange={setPromisedDate}
              onSaveOutcome={saveOutcome}
              onSaveMotherPhone={saveMotherPhone}
              onSendParentMessage={sendParentMessage}
            />
          </Show>
        </main>
      </div>
    </Show>
  );
}
