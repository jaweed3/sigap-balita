import { createEffect, createMemo, createSignal, For, Show } from "solid-js";
import { api, unwrap } from "../api";
import Sidebar, { type NavItem } from "../components/Sidebar";
import OnboardingFlow from "../components/OnboardingFlow";
import LoadingOverlay from "../components/LoadingOverlay";
import FeedbackPopup, { type Feedback } from "../components/FeedbackPopup";
import ErrorPage from "../components/ErrorPage";
import { IconCheckCircle, IconVisits } from "../components/Icons";
import mascotLetsgoo from "../assets/mascot-letsgoo.png";   // berlari — siap berkunjung
import mascotExcited from "../assets/mascot-excited.png";   // senang — semua kunjungan selesai
import mascotCalm from "../assets/mascot-calm.png";         // tenang — belum ada yang selesai
import mascotAngry from "../assets/mascot-angry.png";       // kesal — aksi gagal
import { childDisplayName } from "../lib/format";
import { useOnboarding } from "../lib/useOnboarding";
import type { OutcomeCode, PublicUser } from "../../shared/types";
import KaderTaskCard from "./kader/KaderTaskCard";
import KaderTaskDetail from "./kader/KaderTaskDetail";
import { isDoneStatus, type KaderFilter } from "./kader/outcomes";

export default function KaderView(props: { user: PublicUser; onLogout: () => void }) {
  const [tasks, setTasks] = createSignal<any[]>([]);
  const [loading, setLoading] = createSignal(true);
  const [selectedId, setSelectedId] = createSignal<string | null>(null);
  const [mobilePane, setMobilePane] = createSignal<"list" | "detail">("list");
  const [filter, setFilter] = createSignal<KaderFilter>("todo");
  const [showOutcomeForm, setShowOutcomeForm] = createSignal(false);
  const [outcome, setOutcome] = createSignal<OutcomeCode>("VISITED_BRING_CHILD");
  const [notes, setNotes] = createSignal("");
  const [err, setErr] = createSignal("");
  const [feedback, setFeedback] = createSignal<Feedback | null>(null);
  const [busy, setBusy] = createSignal(false);
  const [tick, setTick] = createSignal(0);
  const [sidebarCollapsed, setSidebarCollapsed] = createSignal(false);
  const {
    show: showOnboarding,
    reopened: reopenedOnboarding,
    close: closeOnboarding,
    reopen: reopenOnboarding,
  } = useOnboarding("sigap_onboarded_kader_v3");

  async function reload() {
    setErr("");
    try {
      const data = await unwrap(api.api.tasks.mine.get() as any);
      const list = (data.tasks ?? []) as any[];
      setTasks(list);
      if (!selectedId() && list.length > 0) {
        const firstActive = list.find((t) => ["ASSIGNED", "IN_PROGRESS"].includes(t.status)) ?? list[0];
        setSelectedId(firstActive.id);
      }
    } catch (e: any) {
      setErr(e?.message ?? "Gagal memuat tugas.");
    } finally {
      setLoading(false);
    }
  }

  createEffect(() => {
    tick();
    reload();
  });

  const selected = createMemo(() => tasks().find((t) => t.id === selectedId()) ?? null);
  const doneCount = createMemo(() => tasks().filter((t) => isDoneStatus(t.status)).length);
  const todoCount = createMemo(() => tasks().filter((t) => !isDoneStatus(t.status)).length);

  const navItems = createMemo<NavItem[]>(() => [
    { id: "todo", label: "Perlu Dikunjungi", icon: <IconVisits />, badge: todoCount(), warn: todoCount() > 0 },
    { id: "done", label: "Sudah Selesai", icon: <IconCheckCircle />, badge: doneCount() },
  ]);

  const visibleTasks = createMemo(() => {
    const list = tasks();
    return filter() === "done" ? list.filter((t) => isDoneStatus(t.status)) : list.filter((t) => !isDoneStatus(t.status));
  });

  function switchFilter(next: KaderFilter) {
    setFilter(next);
    setMobilePane("list");
    const list = next === "done" ? tasks().filter((t) => isDoneStatus(t.status)) : tasks().filter((t) => !isDoneStatus(t.status));
    if (list.length > 0) setSelectedId(list[0].id);
  }

  function openTask(t: any) {
    setSelectedId(t.id);
    setShowOutcomeForm(t.status === "IN_PROGRESS");
    setOutcome("VISITED_BRING_CHILD");
    setNotes("");
    setErr("");
    setMobilePane("detail");
  }

  async function startVisit() {
    const t = selected();
    if (!t) return;
    setBusy(true);
    try {
      await unwrap(api.api.tasks({ id: t.id }).start.post() as any);
      setShowOutcomeForm(true);
      setTick((n) => n + 1);
    } catch (e: any) {
      setFeedback({ kind: "error", message: e?.message ?? "Gagal memulai.", key: Date.now() });
    } finally {
      setBusy(false);
    }
  }

  async function saveOutcome() {
    const t = selected();
    if (!t) return;
    setBusy(true);
    try {
      await unwrap(
        api.api.tasks({ id: t.id }).outcome.post({
          outcome_code: outcome(),
          notes: notes() || undefined,
          client_mutation_id: crypto.randomUUID(),
        } as any) as any
      );
      setFeedback({
        kind: "success",
        message:
          outcome() === "DANGER_SIGN"
            ? `Tanda bahaya pada ${childDisplayName(t)} dieskalasikan ke bidan.`
            : `Kunjungan ${childDisplayName(t)} tersimpan.`,
        key: Date.now(),
      });
      setNotes("");
      setShowOutcomeForm(false);
      setMobilePane("list");
      setTick((n) => n + 1);
    } catch (e: any) {
      setFeedback({ kind: "error", message: e?.message ?? "Gagal menyimpan.", key: Date.now() });
    } finally {
      setBusy(false);
    }
  }

  async function saveMotherPhone(phone: string) {
    const t = selected();
    if (!t) return;
    setBusy(true);
    try {
      await unwrap(api.api.children({ childId: t.child_id }).phone.post({ phone }) as any);
      setFeedback({ kind: "success", message: `Nomor WA ibu ${childDisplayName(t)} tersimpan.`, key: Date.now() });
      setTick((n) => n + 1);
    } catch (e: any) {
      setFeedback({ kind: "error", message: e?.message ?? "Gagal menyimpan nomor WA ibu.", key: Date.now() });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Show
      when={!showOnboarding()}
      fallback={<OnboardingFlow role="KADER" canClose={reopenedOnboarding()} onFinish={closeOnboarding} />}
    >
      <div class={`app-shell ${sidebarCollapsed() ? "collapsed" : ""}`}>
        <LoadingOverlay
          show={loading() || busy()}
          message={busy() ? "Sebentar ya, lagi diproses…" : undefined}
        />
        <FeedbackPopup feedback={feedback()} onClose={() => setFeedback(null)} />
        <Sidebar
          user={props.user}
          items={navItems()}
          activeId={filter()}
          collapsed={sidebarCollapsed()}
          onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
          onSelect={(id) => switchFilter(id as KaderFilter)}
          onHelp={reopenOnboarding}
          onLogout={props.onLogout}
        />

      <main class="main-area">
        <div class="page-header">
          <h1>{filter() === "todo" ? "Perlu Dikunjungi" : "Sudah Selesai"}</h1>
          <span class="muted num" style={{ "font-weight": 600 }}>
            {doneCount()} / {tasks().length} selesai
          </span>
        </div>

        {/* Alert hanya bila sudah ada tugas; gagal muat awal ditangani ErrorPage di bawah. */}
        <Show when={err() && tasks().length > 0}>
          <div class="alert alert-err">
            <img src={mascotAngry} alt="" class="alert-mascot" width="38" height="38" />
            <span>{err()}</span>
            <button class="alert-close" onClick={() => setErr("")}>×</button>
          </div>
        </Show>
        <Show
          when={!loading() && tasks().length > 0}
          fallback={
            <Show
              when={!loading() && tasks().length === 0 && err() ? err() : false}
              fallback={
                <div class="panel empty-state">
                  <Show when={!loading()} fallback={<div aria-hidden="true" />}>
                    <img src={mascotLetsgoo} alt="" class="mascot-img" width="110" height="110" />
                    <div class="muted">Belum ada tugas yang dikirim bidan.</div>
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
                    setTick((n) => n + 1);
                  }}
                />
              )}
            </Show>
          }
        >
          <div class="kader-grid">
            <section class={mobilePane() === "detail" ? "kader-pane-hidden-mobile" : ""}>
              <Show
                when={visibleTasks().length > 0}
                fallback={
                  <div class="panel empty-state">
                    <img src={filter() === "todo" ? mascotExcited : mascotCalm} alt="" class="mascot-img" width="104" height="104" />
                    <div class="muted">
                      {filter() === "todo" ? "Semua kunjungan selesai!" : "Belum ada kunjungan selesai."}
                    </div>
                  </div>
                }
              >
                <For each={visibleTasks()}>
                  {(t: any) => (
                    <KaderTaskCard task={t} selected={selectedId() === t.id} onOpen={openTask} />
                  )}
                </For>
              </Show>
            </section>

            <section class={mobilePane() === "list" ? "kader-pane-hidden-mobile" : ""}>
              <Show when={selected()}>
                {(t) => (
                  <KaderTaskDetail
                    task={t()}
                    busy={busy()}
                    showOutcomeForm={showOutcomeForm()}
                    outcome={outcome()}
                    notes={notes()}
                    onBack={() => setMobilePane("list")}
                    onStartVisit={startVisit}
                    onShowOutcomeForm={() => setShowOutcomeForm(true)}
                    onOutcomeChange={(code) => setOutcome(code)}
                    onNotesChange={(value) => setNotes(value)}
                    onSaveOutcome={saveOutcome}
                    onSaveMotherPhone={saveMotherPhone}
                  />
                )}
              </Show>
            </section>
          </div>
        </Show>
      </main>
      </div>
    </Show>
  );
}
