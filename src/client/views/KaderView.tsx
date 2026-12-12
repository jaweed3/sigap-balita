import {
  createMemo,
  createSignal,
  For,
  onCleanup,
  onMount,
  Show,
} from "solid-js";
import { kaderApi } from "../api";
import Sidebar, { type NavItem } from "../components/Sidebar";
import OnboardingFlow from "../components/OnboardingFlow";
import LoadingOverlay from "../components/LoadingOverlay";
import FeedbackPopup from "../components/FeedbackPopup";
import WorkReminder from "../components/WorkReminder";
import ErrorPage from "../components/ErrorPage";
import {
  IconCheckCircle,
  IconHelp,
  IconMothers,
  IconSettings,
  IconVisits,
} from "../components/Icons";
import mascotLetsgoo from "../assets/mascot-letsgoo.webp"; // berlari — siap berkunjung
import mascotExcited from "../assets/mascot-excited.webp"; // senang — semua kunjungan selesai
import mascotCalm from "../assets/mascot-calm.webp"; // tenang — belum ada yang selesai
import mascotAngry from "../assets/mascot-angry.webp"; // kesal — aksi gagal
import { childDisplayName } from "../lib/format";
import { useOnboarding } from "../lib/useOnboarding";
import type { OutcomeCode, PublicUser } from "../../shared/types";
import { summarizeKaderTasks } from "../../shared/kaderSummary";
import HelpPage from "./panduan/HelpPage";
import KaderTaskCard from "./kader/KaderTaskCard";
import KaderTaskDetail from "./kader/KaderTaskDetail";
import KaderWilayahPage from "./kader/KaderWilayahPage";
import KaderHistoryPage from "./kader/KaderHistoryPage";
import KaderSettingsPage from "./kader/KaderSettingsPage";
import { useKaderData } from "./kader/useKaderData";
import {
  filterKaderTasks,
  groupTasksByRt,
  uniqueRtList,
  type KaderStatusFilter,
} from "./kader/selectors";
import { isActionableStatus } from "./kader/outcomes";

type KaderPage = "hari" | "wilayah" | "riwayat" | "pengaturan" | "panduan";

const PAGE_TITLES: Record<KaderPage, string> = {
  hari: "Perlu Dikunjungi",
  wilayah: "Wilayah Saya",
  riwayat: "Riwayat",
  pengaturan: "Pengaturan",
  panduan: "Panduan",
};

/**
 * Dashboard kader: container tipis (data di useKaderData, halaman di folder
 * kader/). Halaman Hari Ini = daftar kunjungan siklus berjalan + panel detail.
 */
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
    queueCount,
    reloadToday,
    loadBrief,
    loadWilayah,
    loadHistory,
    flushQueue,
    runQueued,
    run,
  } = useKaderData();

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
  const [dangerConfirmed, setDangerConfirmed] = createSignal(false);
  const [mutationId, setMutationId] = createSignal<string>(crypto.randomUUID());
  const [sidebarCollapsed, setSidebarCollapsed] = createSignal(false);
  const {
    show: showOnboarding,
    reopened: reopenedOnboarding,
    close: closeOnboarding,
    reopen: reopenOnboarding,
  } = useOnboarding("sigap_onboarded_kader_v4");

  const selected = createMemo(
    () => tasks().find((t) => t.id === selectedId()) ?? null,
  );
  const counts = createMemo(
    () =>
      summary()?.summary ??
      summarizeKaderTasks(tasks(), summary()?.assignment_rts ?? []),
  );
  const rtOptions = createMemo(() =>
    uniqueRtList(tasks(), summary()?.assignment_rts ?? []),
  );
  const visibleTasks = createMemo(() =>
    filterKaderTasks(tasks(), {
      q: query(),
      rt: rtFilter(),
      status: statusFilter(),
    }),
  );
  const groupedTasks = createMemo(() => groupTasksByRt(visibleTasks()));

  const navItems = createMemo<NavItem[]>(() => [
    {
      id: "hari",
      label: "Hari Ini",
      icon: <IconVisits />,
      badge:
        counts().counts.todo +
        counts().counts.in_progress +
        counts().counts.rescheduled,
      warn: counts().counts.rescheduled > 0,
    },
    {
      id: "wilayah",
      label: "Wilayah Saya",
      icon: <IconMothers />,
      badge:
        wilayah()?.totals?.attention ?? summary()?.assignment_rts?.length ?? 0,
    },
    {
      id: "riwayat",
      label: "Riwayat",
      icon: <IconCheckCircle />,
      badge: historyLoaded() ? historyTasks().length : undefined,
    },
    { id: "pengaturan", label: "Pengaturan", icon: <IconSettings /> },
    {
      id: "panduan",
      label: "Buka panduan",
      icon: <IconHelp />,
      section: "Panduan",
    },
  ]);

  function resetDraft() {
    setOutcome("VISITED_BRING_CHILD");
    setNotes("");
    setDangerConfirmed(false);
    setMutationId(crypto.randomUUID());
  }

  function pickInitial(list: any[]) {
    const first = list.find((t) => isActionableStatus(t.status)) ?? list[0];
    if (first && !selectedId()) setSelectedId(first.id);
  }

  async function init() {
    const list = await reloadToday();
    pickInitial(list);
    const sel = selectedId();
    if (sel) loadBrief(sel);
  }

  onMount(() => {
    init();
    const onOnline = () => {
      flushQueue();
    };
    const onVisible = () => {
      if (document.visibilityState === "visible" && queueCount() > 0)
        flushQueue();
    };
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisible);
    onCleanup(() => {
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisible);
    });
  });

  function goPage(next: KaderPage) {
    setPage(next);
    if (next === "wilayah" && !wilayah()) loadWilayah({});
    if (next === "riwayat" && !historyLoaded()) loadHistory();
  }

  function openTask(t: any) {
    setSelectedId(t.id);
    resetDraft();
    setShowOutcomeForm(t.status === "IN_PROGRESS");
    setMobilePane("detail");
    loadBrief(t.id);
  }

  async function refreshKeepingSelection() {
    const list = await reloadToday();
    const sel = selectedId();
    if (sel && list.some((t) => t.id === sel)) loadBrief(sel);
    else pickInitial(list);
    return list;
  }

  async function startVisit() {
    const t = selected();
    if (!t) return;
    const result = await runQueued(
      async () => {
        await kaderApi.startTask(t.id);
      },
      "Kunjungan dimulai. Selamat berkunjung!",
      {
        key: `start:${t.id}`,
        kind: "start",
        label: `Mulai kunjungan ${childDisplayName(t)}`,
        payload: { taskId: t.id },
        queuedAt: new Date().toISOString(),
      },
      "Mulai kunjungan tersimpan offline — akan dimulai di server saat online.",
    );
    if (result !== "error") {
      setShowOutcomeForm(true);
      if (result === "ok") refreshKeepingSelection();
    }
  }

  async function saveOutcome() {
    const t = selected();
    if (!t) return;
    if (outcome() === "DANGER_SIGN" && !dangerConfirmed()) {
      setDangerConfirmed(true);
      return;
    }
    const payload = {
      taskId: t.id,
      outcome_code: outcome(),
      notes: notes().trim() || undefined,
      client_mutation_id: mutationId(),
    };
    const result = await runQueued(
      async () => {
        await kaderApi.recordOutcome(t.id, payload);
      },
      outcome() === "DANGER_SIGN"
        ? `Tanda bahaya pada ${childDisplayName(t)} dieskalasikan ke bidan.`
        : `Kunjungan ${childDisplayName(t)} tersimpan.`,
      {
        key: payload.client_mutation_id,
        kind: "outcome",
        label: `Hasil kunjungan ${childDisplayName(t)}`,
        payload,
        queuedAt: new Date().toISOString(),
      },
    );
    if (result === "error") return;
    setShowOutcomeForm(false);
    setMobilePane("list");
    resetDraft();
    const list = result === "ok" ? await reloadToday() : tasks();
    const next = list.find(
      (x) => x.id !== t.id && isActionableStatus(x.status),
    );
    if (next) {
      setSelectedId(next.id);
      loadBrief(next.id);
    } else {
      setSelectedId(null);
    }
  }

  async function saveMotherPhone(phone: string) {
    const t = selected();
    if (!t) return;
    const result = await runQueued(
      async () => {
        await kaderApi.updateMotherPhone(t.child_id, phone);
      },
      `Nomor WA ibu ${childDisplayName(t)} tersimpan.`,
      {
        key: `phone:${t.child_id}:${phone}`,
        kind: "phone",
        label: `Nomor WA ibu ${childDisplayName(t)}`,
        payload: { childId: t.child_id, phone },
        queuedAt: new Date().toISOString(),
      },
    );
    if (result === "ok") refreshKeepingSelection();
  }

  async function sendParentMessage(kind: "reminder" | "followup") {
    const t = selected();
    if (!t) return;
    const sentInfo: {
      value: { delivered?: boolean; queued?: boolean } | null;
    } = { value: null };
    const ok = await run(
      async () => {
        sentInfo.value = await kaderApi.parentMessage(t.id, kind);
      },
      kind === "reminder"
        ? "Pengingat WA diproses."
        : "Tindak lanjut WA (template) diproses.",
    );
    if (ok) {
      if (sentInfo.value?.queued && !sentInfo.value?.delivered) {
        setFeedback({
          kind: "success",
          message:
            kind === "reminder"
              ? "Pengingat tercatat di outbox simulasi — belum terkirim via WhatsApp."
              : "Tindak lanjut tercatat di outbox simulasi — belum terkirim via WhatsApp.",
          key: Date.now(),
        });
      }
      loadBrief(t.id);
    }
  }

  async function syncNow() {
    const r = await flushQueue();
    if (r.sent > 0 && selectedId()) loadBrief(selectedId()!);
  }

  const statusChips: Array<{ id: KaderStatusFilter; label: string }> = [
    { id: "all", label: "Semua" },
    { id: "actionable", label: "Belum / Berjalan" },
    { id: "rescheduled", label: "Jadwal ulang" },
    { id: "escalated", label: "Eskalasi ke bidan" },
    { id: "done", label: "Selesai" },
  ];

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
            <span class="muted num" style={{ "font-weight": 600 }}>
              {counts().counts.done} / {counts().counts.total} selesai
            </span>
          </div>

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
            <Show when={err() && tasks().length > 0}>
              <div class="alert alert-err">
                <img
                  src={mascotAngry}
                  alt=""
                  class="alert-mascot"
                  width="38"
                  height="38"
                />
                <span>{err()}</span>
                <button
                  type="button"
                  class="btn btn-outline btn-sm"
                  onClick={() => {
                    setErr("");
                    setLoading(true);
                    init();
                  }}
                >
                  Coba lagi
                </button>
                <button class="alert-close" onClick={() => setErr("")}>
                  ×
                </button>
              </div>
            </Show>

            <Show
              when={!loading() && tasks().length > 0}
              fallback={
                <Show
                  when={
                    !loading() && tasks().length === 0 && err() ? err() : false
                  }
                  fallback={
                    <div class="panel empty-state">
                      <Show
                        when={!loading()}
                        fallback={<div aria-hidden="true" />}
                      >
                        <img
                          src={mascotLetsgoo}
                          alt=""
                          class="mascot-img"
                          width="110"
                          height="110"
                        />
                        <div class="muted">
                          Belum ada tugas yang dikirim bidan.
                        </div>
                      </Show>
                    </div>
                  }
                >
                  {(e) => (
                    <ErrorPage
                      embedded
                      detail={e()}
                      onRetry={() => {
                        setErr("");
                        setLoading(true);
                        init();
                      }}
                    />
                  )}
                </Show>
              }
            >
              <div
                class="kader-summary-strip"
                role="group"
                aria-label="Ringkasan tugas"
              >
                <button
                  type="button"
                  class={`kader-stat ${statusFilter() === "actionable" ? "active" : ""}`}
                  onClick={() => setStatusFilter("actionable")}
                >
                  <b class="num">
                    {counts().counts.todo + counts().counts.in_progress}
                  </b>
                  <span>perlu dikunjungi</span>
                </button>
                <button
                  type="button"
                  class={`kader-stat ${statusFilter() === "rescheduled" ? "active" : ""}`}
                  onClick={() => setStatusFilter("rescheduled")}
                >
                  <b class="num">{counts().counts.rescheduled}</b>
                  <span>jadwal ulang</span>
                </button>
                <button
                  type="button"
                  class={`kader-stat ${statusFilter() === "escalated" ? "active" : ""}`}
                  onClick={() => setStatusFilter("escalated")}
                >
                  <b class="num">{counts().counts.escalated}</b>
                  <span>eskalasi ke bidan</span>
                </button>
                <button
                  type="button"
                  class={`kader-stat ${statusFilter() === "done" ? "active" : ""}`}
                  onClick={() => setStatusFilter("done")}
                >
                  <b class="num">{counts().counts.done}</b>
                  <span>selesai</span>
                </button>
                <button
                  type="button"
                  class="btn btn-outline btn-sm kader-refresh"
                  disabled={busy()}
                  onClick={() => refreshKeepingSelection()}
                >
                  Segarkan
                </button>
              </div>

              <div class="kader-toolbar">
                <input
                  type="search"
                  placeholder="Cari nama ibu / anak / RT…"
                  value={query()}
                  onInput={(e) => setQuery(e.currentTarget.value)}
                  aria-label="Cari tugas"
                />
                <select
                  value={rtFilter()}
                  onChange={(e) => setRtFilter(e.currentTarget.value)}
                  aria-label="Filter RT"
                >
                  <option value="ALL">Semua RT</option>
                  <For each={rtOptions()}>
                    {(r) => <option value={r}>{r}</option>}
                  </For>
                </select>
                <div
                  class="kader-filter-chips"
                  role="group"
                  aria-label="Filter status"
                >
                  <For each={statusChips}>
                    {(c) => (
                      <button
                        type="button"
                        class={`chip kader-filter-chip ${statusFilter() === c.id ? "chip-teal" : "chip-grey"}`}
                        aria-pressed={statusFilter() === c.id}
                        onClick={() => setStatusFilter(c.id)}
                      >
                        {c.label}
                      </button>
                    )}
                  </For>
                </div>
              </div>

              <div class="kader-grid">
                <section
                  class={
                    mobilePane() === "detail" ? "kader-pane-hidden-mobile" : ""
                  }
                >
                  <Show
                    when={visibleTasks().length > 0}
                    fallback={
                      <div class="panel empty-state">
                        <img
                          src={
                            statusFilter() === "all" ||
                            statusFilter() === "actionable"
                              ? mascotExcited
                              : mascotCalm
                          }
                          alt=""
                          class="mascot-img"
                          width="104"
                          height="104"
                        />
                        <div class="muted">
                          {statusFilter() === "all" ||
                          statusFilter() === "actionable"
                            ? "Semua kunjungan selesai!"
                            : "Tidak ada tugas pada filter ini."}
                        </div>
                        <Show when={statusFilter() !== "all"}>
                          <button
                            type="button"
                            class="btn btn-outline btn-sm"
                            onClick={() => {
                              setStatusFilter("all");
                              setQuery("");
                              setRtFilter("ALL");
                            }}
                          >
                            Lihat semua tugas
                          </button>
                        </Show>
                      </div>
                    }
                  >
                    <For each={groupedTasks()}>
                      {(group) => (
                        <div class="kader-rt-group">
                          <h3>
                            {group.rt_rw}{" "}
                            <span class="muted num">
                              ({group.tasks.length})
                            </span>
                          </h3>
                          <For each={group.tasks}>
                            {(t: any) => (
                              <KaderTaskCard
                                task={t}
                                selected={selectedId() === t.id}
                                onOpen={openTask}
                              />
                            )}
                          </For>
                        </div>
                      )}
                    </For>
                  </Show>
                </section>

                <section
                  class={
                    mobilePane() === "list" ? "kader-pane-hidden-mobile" : ""
                  }
                >
                  <Show
                    when={selected()}
                    fallback={
                      <div class="panel empty-state">
                        <div class="muted">
                          Pilih tugas di daftar untuk melihat brief kunjungan.
                        </div>
                      </div>
                    }
                  >
                    {(t) => (
                      <KaderTaskDetail
                        task={t()}
                        brief={brief()}
                        loadingBrief={briefLoading()}
                        busy={busy()}
                        showOutcomeForm={showOutcomeForm()}
                        outcome={outcome()}
                        notes={notes()}
                        dangerConfirmed={dangerConfirmed()}
                        onBack={() => setMobilePane("list")}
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
                        onSaveOutcome={saveOutcome}
                        onSaveMotherPhone={saveMotherPhone}
                        onSendParentMessage={sendParentMessage}
                      />
                    )}
                  </Show>
                </section>
              </div>
            </Show>
          </Show>
        </main>
      </div>
    </Show>
  );
}
