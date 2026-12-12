import { createMemo, createSignal, onCleanup, onMount, Show } from "solid-js";
import { bidanApi } from "../api";
import Sidebar, { type NavItem } from "../components/Sidebar";
import OnboardingFlow from "../components/OnboardingFlow";
import LoadingOverlay from "../components/LoadingOverlay";
import ErrorPage from "../components/ErrorPage";
import FeedbackPopup from "../components/FeedbackPopup";
import WorkReminder from "../components/WorkReminder";
import {
  IconAgent,
  IconEval,
  IconHelp,
  IconImport,
  IconMothers,
  IconReferral,
  IconSettings,
  IconVaccine,
  IconVisits,
} from "../components/Icons";
import type { PublicUser } from "../../shared/types";
import { useOnboarding } from "../lib/useOnboarding";
import HelpPage from "./panduan/HelpPage";
import IbuMonitorView from "./IbuMonitorView";
import VaksinView from "./VaksinView";
import AgentTracePage from "./bidan/AgentTracePage";
import ImportPage from "./bidan/ImportPage";
import ImportValidationPage from "./bidan/ImportValidationPage";
import EvalPage from "./bidan/EvalPage";
import ReferralsSection from "./bidan/ReferralsSection";
import SettingsPage from "./bidan/SettingsPage";
import VisitDetailModal from "./bidan/VisitDetailModal";
import VisitsPage from "./bidan/VisitsPage";
import { countTasks, filterTasks, pageTitleFor } from "./bidan/selectors";
import { countWaAttention } from "./bidan/waLog";
import { useBidanData } from "./bidan/useBidanData";
import { useHashPageTab } from "./bidan/useHashPageTab";
import type { PageTab, QueueFilter } from "./bidan/types";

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
  const [sidebarCollapsed, setSidebarCollapsed] = createSignal(false);
  const [detailTaskId, setDetailTaskId] = createSignal<string | null>(null);
  const {
    show: showOnboarding,
    reopened: reopenedOnboarding,
    close: closeOnboarding,
    reopen: reopenOnboarding,
  } = useOnboarding("sigap_onboarded_bidan_v3");

  function closeDetail() {
    setDetailTaskId(null);
    setPostponing(null);
  }

  function requestPostpone(task: any) {
    setDetailTaskId(task.id);
    setPostponing(task.id);
    setReason("");
  }

  // Shortcut Esc untuk menutup popup detail kunjungan
  onMount(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && detailTaskId()) closeDetail();
    };
    window.addEventListener("keydown", onKey);
    onCleanup(() => window.removeEventListener("keydown", onKey));
  });

  const tasks = () => (data()?.tasks ?? []) as any[];
  const detailTask = createMemo(
    () => tasks().find((t) => t.id === detailTaskId()) ?? null,
  );
  const referrals = () => (data()?.referrals ?? []) as any[];
  const messages = () => (data()?.messages ?? []) as any[];

  const counts = createMemo(() => countTasks(tasks()));

  const navItems = createMemo<NavItem[]>(() => [
    {
      id: "visits",
      label: "Perlu Kunjungan",
      icon: <IconVisits />,
      badge: counts().total,
    },
    {
      id: "ibu",
      label: "Data Ibu & Balita",
      icon: <IconMothers />,
      badge: data()?.summary?.S,
    },
    {
      id: "vaksin",
      label: "Vaksinasi",
      icon: <IconVaccine />,
      badge: data()?.immunization_totals?.children_with_missed,
      warn: (data()?.immunization_totals?.children_with_missed ?? 0) > 0,
    },
    {
      id: "referrals",
      label: "Rujukan",
      icon: <IconReferral />,
      badge: referrals().length,
      warn: (data()?.referral_counts?.pending ?? 0) > 0,
    },
    {
      id: "eval",
      label: "Evaluasi & WA",
      icon: <IconEval />,
      // Badge = yang perlu perhatian (tanda bahaya / belum terkirim),
      // bukan total pesan — angka yang bisa ditindaklanjuti.
      badge: countWaAttention(messages()) || undefined,
      warn: countWaAttention(messages()) > 0,
    },
    { id: "import", label: "Impor Data", icon: <IconImport /> },
    {
      id: "agent",
      label: "Pindaian Agen",
      icon: <IconAgent />,
      badge: counts().pending,
      warn: counts().pending > 0,
    },
    { id: "settings", label: "Pengaturan", icon: <IconSettings /> },
    {
      id: "panduan",
      label: "Buka panduan",
      icon: <IconHelp />,
      section: "Panduan",
    },
  ]);

  const filteredTasks = createMemo(() =>
    filterTasks(tasks(), filter(), query()),
  );

  const puskesmasName = () => data()?.posyandu?.puskesmas_name ?? "Puskesmas";

  const pageTitle = () =>
    pageTitleFor(page(), data()?.cycle?.period_label ?? undefined);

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
        <LoadingOverlay
          show={busy() || (!data() && !err())}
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
          onSelect={(id) => goToPage(id as PageTab)}
          onLogout={props.onLogout}
        />

        <main class="main-area">
          <div class="page-header">
            <h1>{pageTitle()}</h1>
            {/* Kirim ke kader hanya muncul bila ada tugas yang sudah disetujui.
              Persetujuan tetap manual per anak (tombol di tiap baris & popup). */}
            <Show when={page() === "visits" && data()}>
              {(d) => (
                <Show when={counts().approved > 0}>
                  <div class="header-actions">
                    <button
                      class="btn"
                      disabled={busy()}
                      title="Kirim tugas yang sudah disetujui ke kader dan WhatsApp ke ibu"
                      onClick={() =>
                        act(
                          async () => bidanApi.dispatchCycle(d().cycle.id),
                          `${counts().approved} tugas dikirim ke kader. Pengingat ibu terkirim via WhatsApp atau tercatat di outbox sesuai provider.`,
                        )
                      }
                    >
                      Kirim {counts().approved} tugas ke kader
                    </button>
                  </div>
                </Show>
              )}
            </Show>
          </div>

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
                  <VisitsPage
                    data={d()}
                    counts={counts()}
                    tasks={filteredTasks()}
                    filter={filter()}
                    query={query()}
                    busy={busy()}
                    act={act}
                    onFilterChange={(next) => setFilter(next)}
                    onQueryChange={(value) => setQuery(value)}
                    onOpenTask={(taskId) => setDetailTaskId(taskId)}
                    onPostponeRequest={requestPostpone}
                  />
                  {/* POPUP DETAIL KUNJUNGAN IBU */}
                  <Show when={detailTask()}>
                    {(t) => (
                      <VisitDetailModal
                        task={t()}
                        busy={busy()}
                        postponingTaskId={postponing()}
                        reason={reason()}
                        act={act}
                        onClose={closeDetail}
                        onStartPostpone={(taskId) => {
                          setPostponing(taskId);
                          setReason("");
                        }}
                        onReasonChange={(value) => setReason(value)}
                      />
                    )}
                  </Show>
                </Show>

                <Show when={page() === "ibu"}>
                  <IbuMonitorView
                    puskesmasName={puskesmasName()}
                    onOpenReferrals={() => goToPage("referrals")}
                    onOpenVaccines={() => goToPage("vaksin")}
                  />
                </Show>

                <Show when={page() === "vaksin"}>
                  <VaksinView />
                </Show>

                {/* PAGE 2: RUJUKAN — alur & transisi dihitung backend (domain/referral.ts) */}
                <Show when={page() === "referrals"}>
                  <ReferralsSection
                    data={d()}
                    referrals={referrals()}
                    busy={busy()}
                    act={act}
                    puskesmasName={puskesmasName()}
                  />
                </Show>

                <Show when={page() === "eval"}>
                  <EvalPage
                    data={d()}
                    evalData={evalData()}
                    messages={messages()}
                    busy={busy()}
                    act={act}
                    confirmClose={confirmClose()}
                    confirmReset={confirmReset()}
                    onConfirmCloseChange={(value) => setConfirmClose(value)}
                    onConfirmResetChange={(value) => setConfirmReset(value)}
                    onOpenTask={(taskId) => {
                      goToPage("visits");
                      setDetailTaskId(taskId);
                    }}
                  />
                </Show>

                {/* Halaman IMPOR DATA — terpisah dari pindaian agen (satu urusan per halaman) */}
                <Show when={page() === "import"}>
                  <ImportPage
                    act={act}
                    onValidated={(id) => goToPage("import-validation", id)}
                  />
                </Show>

                {/* Halaman VALIDASI IMPOR — verdict per baris + keputusan threshold, sebelum konfirmasi */}
                <Show when={page() === "import-validation"}>
                  <ImportValidationPage
                    importRunId={param() || undefined}
                    act={act}
                    onBackImport={() => goToPage("import")}
                    onOpenAgent={() => goToPage("agent")}
                  />
                </Show>

                {/* PAGE 4: PINDAIAN AGEN — ringkasan di atas, langkah diterjemahkan backend (domain/agentTrace.ts) */}
                <Show when={page() === "agent"}>
                  <AgentTracePage data={d()} busy={busy()} act={act} />
                </Show>

                {/* SECTION KHUSUS: PANDUAN — hub bantuan per topik (SKDN di urutan pertama) */}
                <Show when={page() === "panduan"}>
                  <HelpPage role="BIDAN" onReplayTour={reopenOnboarding} />
                </Show>

                {/* PAGE 5: PENGATURAN — koneksi WhatsApp (Baileys) + akun */}
                <Show when={page() === "settings"}>
                  <SettingsPage
                    data={d()}
                    user={props.user}
                    onLogout={props.onLogout}
                    act={act}
                    busy={busy()}
                  />
                </Show>
              </>
            )}
          </Show>
        </main>
      </div>
    </Show>
  );
}
