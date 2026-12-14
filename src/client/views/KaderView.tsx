import { createMemo, createSignal, Show } from "solid-js";
import Sidebar from "../components/Sidebar";
import OnboardingFlow from "../components/OnboardingFlow";
import LoadingOverlay from "../components/LoadingOverlay";
import FeedbackPopup from "../components/FeedbackPopup";
import WorkReminder from "../components/WorkReminder";
import { fmtDateTimeId } from "../lib/format";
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
import { buildKaderNavItems } from "./kaderView/buildKaderNavItems";
import { useKaderActions } from "./kaderView/useKaderActions";
import KaderTodayPage from "./kaderView/KaderTodayPage";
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

  const [page, setPage] = createSignal<KaderPage>("hari");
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
  // Sidebar default terlipat (icon rail) supaya konten yang bersih di depan.
  const [sidebarCollapsed, setSidebarCollapsed] = createSignal(true);
  const {
    show: showOnboarding,
    reopened: reopenedOnboarding,
    close: closeOnboarding,
    reopen: reopenOnboarding,
  } = useOnboarding("sigap_onboarded_kader_v4");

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
        <LoadingOverlay
          show={loading() || busy()}
          message={busy() ? "Sebentar ya, lagi diproses…" : undefined}
        />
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
          onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
          onSelect={(id) => goPage(id as KaderPage)}
          onLogout={props.onLogout}
        />

        <main class="main-area">
          <div class="page-header">
            <h1>
              {PAGE_TITLES[page()]}
              {page() === "hari" && summary()?.cycle ? (
                <span class="muted"> · {summary().cycle.period_label}</span>
              ) : null}
            </h1>
            <div class="header-actions">
              <Show when={dataSource() === "cache"}>
                <span class="offline-chip" role="status">
                  Luring · data{" "}
                  {lastSync() ? fmtDateTimeId(lastSync()) : "tersimpan"}
                </span>
              </Show>
              <span class="muted num" style={{ "font-weight": 600 }}>
                {counts().counts.done} / {counts().counts.total} selesai
              </span>
            </div>
          </div>

          <Show when={dataSource() === "cache"}>
            <div class="alert kader-offline-banner is-cache" role="status">
              <span>
                <strong>Mode luring.</strong>{" "}
                {offlineStale()
                  ? "Data tersimpan sudah lama — sambungkan internet untuk memperbarui."
                  : `Data terakhir ${fmtDateTimeId(lastSync())}. Hasil kunjungan tetap bisa disimpan dan dikirim saat online.`}
              </span>
              <button
                type="button"
                class="btn btn-outline btn-sm"
                disabled={busy()}
                onClick={retryToday}
              >
                Coba sambungkan
              </button>
            </div>
          </Show>

          <Show when={queueCount() > 0}>
            <div class="alert kader-offline-banner">
              <span>
                {queueCount()} data kunjungan belum terkirim (offline). Data
                tersimpan aman di perangkat ini.
              </span>
              <button
                type="button"
                class="btn btn-outline btn-sm"
                disabled={busy()}
                onClick={syncNow}
              >
                Sinkronkan sekarang
              </button>
            </div>
          </Show>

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
