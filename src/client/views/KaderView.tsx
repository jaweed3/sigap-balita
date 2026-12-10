import { createEffect, createMemo, createSignal, For, Show } from "solid-js";
import { api, unwrap } from "../api";
import Sidebar, { type NavItem } from "../components/Sidebar";
import OnboardingFlow from "../components/OnboardingFlow";
import BabyAvatar from "../components/BabyAvatar";
import LoadingOverlay from "../components/LoadingOverlay";
import ErrorPage from "../components/ErrorPage";
import { IconCheckCircle, IconVisits } from "../components/Icons";
import mascotLetsgoo from "../assets/mascot-letsgoo.png";   // berlari — siap berkunjung
import mascotExcited from "../assets/mascot-excited.png";   // senang — semua kunjungan selesai
import mascotCalm from "../assets/mascot-calm.png";         // tenang — belum ada yang selesai
import mascotAngry from "../assets/mascot-angry.png";       // kesal — aksi gagal
import mascotBlushing from "../assets/mascot-blushing.png"; // malu-malu senang — hasil tersimpan
import mascotCook from "../assets/mascot-cook.png";         // juru masak — Jelaskan/MPASI pada SAJI
import { ageLabel, childDisplayName, motherLabel, outcomeLabel, parseJson, taskStatusLabel, taskStatusTone } from "../lib/format";
import { OUTCOME_LABELS, type OutcomeCode, type PublicUser } from "../../shared/types";

const MET_OUTCOMES: OutcomeCode[] = [
  "VISITED_BRING_CHILD",
  "VISITED_IMMUNIZATION_SCHEDULE",
  "DANGER_SIGN",
];

const OTHER_OUTCOMES: OutcomeCode[] = [
  "HOUSE_EMPTY",
  "CHILD_SICK",
  "RESCHEDULE_PARENT_CHOICE",
  "MOVED",
  "REFUSED",
];

type KaderFilter = "todo" | "done";

export default function KaderView(props: { user: PublicUser; onLogout: () => void }) {
  const [tasks, setTasks] = createSignal<any[]>([]);
  const [loading, setLoading] = createSignal(true);
  const [selectedId, setSelectedId] = createSignal<string | null>(null);
  const [mobilePane, setMobilePane] = createSignal<"list" | "detail">("list");
  const [filter, setFilter] = createSignal<KaderFilter>("todo");
  const [showOutcomeForm, setShowOutcomeForm] = createSignal(false);
  const [outcome, setOutcome] = createSignal<OutcomeCode>("VISITED_BRING_CHILD");
  const [notes, setNotes] = createSignal("");
  const [msg, setMsg] = createSignal("");
  const [err, setErr] = createSignal("");
  const [busy, setBusy] = createSignal(false);
  const [tick, setTick] = createSignal(0);
  const [sidebarCollapsed, setSidebarCollapsed] = createSignal(false);
  const [reopenedOnboarding, setReopenedOnboarding] = createSignal(false);
  const [showOnboarding, setShowOnboarding] = createSignal(
    typeof localStorage !== "undefined" && !localStorage.getItem("sigap_onboarded_kader")
  );

  function closeOnboarding() {
    if (typeof localStorage !== "undefined") localStorage.setItem("sigap_onboarded_kader", "1");
    setShowOnboarding(false);
    setReopenedOnboarding(false);
  }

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
  const isDoneStatus = (s: string) => ["COMPLETED", "ESCALATED", "RESCHEDULED", "CLOSED"].includes(s);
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
    setErr("");
    setMsg("");
    setBusy(true);
    try {
      await unwrap(api.api.tasks({ id: t.id }).start.post() as any);
      setShowOutcomeForm(true);
      setTick((n) => n + 1);
    } catch (e: any) {
      setErr(e?.message ?? "Gagal memulai.");
    } finally {
      setBusy(false);
    }
  }

  async function saveOutcome() {
    const t = selected();
    if (!t) return;
    setErr("");
    setMsg("");
    setBusy(true);
    try {
      await unwrap(
        api.api.tasks({ id: t.id }).outcome.post({
          outcome_code: outcome(),
          notes: notes() || undefined,
          client_mutation_id: crypto.randomUUID(),
        } as any) as any
      );
      setMsg(
        outcome() === "DANGER_SIGN"
          ? `Tanda bahaya pada ${childDisplayName(t)} dieskalasikan ke bidan.`
          : `Kunjungan ${childDisplayName(t)} tersimpan.`
      );
      setNotes("");
      setShowOutcomeForm(false);
      setMobilePane("list");
      setTick((n) => n + 1);
    } catch (e: any) {
      setErr(e?.message ?? "Gagal menyimpan.");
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
        <Sidebar
          user={props.user}
          items={navItems()}
          activeId={filter()}
          collapsed={sidebarCollapsed()}
          onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
          onSelect={(id) => switchFilter(id as KaderFilter)}
          onHelp={() => {
            setReopenedOnboarding(true);
            setShowOnboarding(true);
          }}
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
        <Show when={msg()}>
          <div class="alert alert-ok">
            <img src={mascotBlushing} alt="" class="alert-mascot" width="38" height="38" />
            <span>{msg()}</span>
            <button class="alert-close" onClick={() => setMsg("")}>×</button>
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
                    <button
                      type="button"
                      class={`kader-task-card ${selectedId() === t.id ? "selected" : ""}`}
                      style={{ display: "flex", gap: "12px", "align-items": "flex-start", "text-align": "left" }}
                      onClick={() => openTask(t)}
                    >
                      <BabyAvatar child={t} size={52} />
                      <div style={{ flex: "1", "min-width": "0" }}>
                      <div style={{ display: "flex", "justify-content": "space-between", "align-items": "center", gap: "8px" }}>
                        <strong style={{ "font-size": "16px" }}>{childDisplayName(t)}</strong>
                        <span class={`chip chip-${taskStatusTone(t.status)}`}>{taskStatusLabel(t.status)}</span>
                      </div>
                      <div class="small muted" style={{ "margin-top": "3px" }}>
                        {motherLabel(t)} · {ageLabel(t.date_of_birth)} · {t.rt_rw}
                      </div>
                      <div class="small muted" style={{ "margin-top": "5px" }}>
                        {parseJson(t.reason_flags).map((f: any) => f.detail).join(" · ")}
                      </div>
                      <Show when={t.outcome_code}>
                        <div class="small" style={{ color: "var(--emerald-deep)", "font-weight": 600, "margin-top": "6px" }}>
                          {outcomeLabel(t.outcome_code)}
                        </div>
                      </Show>
                      </div>
                    </button>
                  )}
                </For>
              </Show>
            </section>

            <section class={mobilePane() === "list" ? "kader-pane-hidden-mobile" : ""}>
              <Show when={selected()}>
                {(t) => (
                  <div class="panel">
                    <button
                      type="button"
                      class="btn btn-outline btn-sm mobile-back"
                      onClick={() => setMobilePane("list")}
                    >
                      ← Daftar
                    </button>

                    <div style={{ display: "flex", "justify-content": "space-between", "align-items": "flex-start", gap: "10px" }}>
                      <div style={{ display: "flex", gap: "12px", "align-items": "center", "min-width": "0" }}>
                        <BabyAvatar child={t()} size={60} />
                        <div style={{ "min-width": "0" }}>
                          <h2 style={{ margin: "0 0 4px" }}>{childDisplayName(t())}</h2>
                          <div class="small muted">
                            {motherLabel(t())} · {ageLabel(t().date_of_birth)} · {t().rt_rw} · KIA: {t().has_kia_book ? "Ada" : "Tidak ada"}
                          </div>
                        </div>
                      </div>
                      <span class={`chip chip-${taskStatusTone(t().status)}`}>{taskStatusLabel(t().status)}</span>
                    </div>

                    <ul style={{ margin: "12px 0", "padding-left": "20px", color: "var(--ink-soft)" }}>
                      <For each={parseJson(t().reason_flags)}>
                        {(f: any) => <li>{f.detail}</li>}
                      </For>
                    </ul>

                    <div class="saji-strip">
                      <img src={mascotCook} alt="Maskot juru masak — Jelaskan MPASI saat kunjungan" class="saji-mascot" width="56" height="56" />
                      <span class="saji-tag"><b>S</b>alam</span>
                      <span class="saji-tag"><b>A</b>jak bicara</span>
                      <span class="saji-tag"><b>J</b>elaskan</span>
                      <span class="saji-tag"><b>I</b>ngatkan KIA</span>
                    </div>

                    <Show when={t().status === "ASSIGNED" && !showOutcomeForm()}>
                      <button class="btn btn-lg" disabled={busy()} onClick={startVisit}>
                        {busy() ? "Memulai…" : "Mulai Kunjungan"}
                      </button>
                      <button
                        type="button"
                        class="btn btn-outline btn-sm"
                        style={{ width: "100%", "margin-top": "10px" }}
                        onClick={() => setShowOutcomeForm(true)}
                      >
                        Langsung catat hasil
                      </button>
                    </Show>

                    <Show when={t().status === "IN_PROGRESS" || (t().status === "ASSIGNED" && showOutcomeForm())}>
                      <div style={{ "border-top": "1px solid var(--line)", "padding-top": "12px" }}>
                        <div class="outcome-group-label">Ditemui</div>
                        <div class="outcome-grid">
                          <For each={MET_OUTCOMES}>
                            {(code) => (
                              <button
                                type="button"
                                class={`outcome-btn ${outcome() === code ? "selected" : ""} ${code === "DANGER_SIGN" ? "danger" : ""}`}
                                onClick={() => setOutcome(code)}
                              >
                                <span class="radio-dot" />
                                <span>{OUTCOME_LABELS[code]}</span>
                              </button>
                            )}
                          </For>
                        </div>

                        <div class="outcome-group-label">Belum Berhasil</div>
                        <div class="outcome-grid">
                          <For each={OTHER_OUTCOMES}>
                            {(code) => (
                              <button
                                type="button"
                                class={`outcome-btn ${outcome() === code ? "selected" : ""}`}
                                onClick={() => setOutcome(code)}
                              >
                                <span class="radio-dot" />
                                <span>{OUTCOME_LABELS[code]}</span>
                              </button>
                            )}
                          </For>
                        </div>

                        <div class="field" style={{ "margin-top": "14px" }}>
                          <textarea
                            placeholder="Catatan singkat (opsional)…"
                            value={notes()}
                            onInput={(e) => setNotes(e.currentTarget.value)}
                          />
                        </div>

                        <button class="btn btn-lg" disabled={busy()} onClick={saveOutcome}>
                          {busy() ? "Menyimpan…" : "Simpan Hasil"}
                        </button>
                      </div>
                    </Show>

                    <Show when={isDoneStatus(t().status)}>
                      <div class="alert alert-ok" style={{ "margin-top": "12px", "margin-bottom": 0 }}>
                        <div>
                          <Show when={t().outcome_code}>
                            <div>{outcomeLabel(t().outcome_code)}</div>
                          </Show>
                          <Show when={t().outcome_notes_saved}>
                            <div class="small muted">{t().outcome_notes_saved}</div>
                          </Show>
                        </div>
                      </div>
                    </Show>
                  </div>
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
