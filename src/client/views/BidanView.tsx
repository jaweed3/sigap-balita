import { createEffect, createMemo, createSignal, For, onCleanup, onMount, Show } from "solid-js";
import { api, unwrap } from "../api";
import Sidebar, { type NavItem } from "../components/Sidebar";
import OnboardingFlow from "../components/OnboardingFlow";
import IbuMonitorView from "./IbuMonitorView";
import ReferralsView from "./ReferralsView";
import BabyAvatar from "../components/BabyAvatar";
import VaksinView from "./VaksinView";
import { IconAgent, IconArrowUpRight, IconEval, IconMothers, IconReferral, IconVaccine, IconVisits } from "../components/Icons";
import mascotWonder from "../assets/mascot-wonder.png"; // berpikir/mencari — daftar tanpa hasil
import mascotCalm from "../assets/mascot-calm.png";     // tenang — tidak ada alasan terdeteksi
import mascotTired from "../assets/mascot-tired.png";   // lelah menunggu — belum ada laporan kader
import mascotHaha from "../assets/mascot-haha.png";     // santai — belum ada pesan WA
import mascotAngry from "../assets/mascot-angry.png";   // kesal — aksi gagal
import mascotHeiyaa from "../assets/mascot-heiyaa.png"; // semangat — aksi berhasil
import type { PublicUser } from "../../shared/types";
import {
  ageLabel,
  childDisplayName,
  fmtDateOnly,
  motherLabel,
  outcomeLabel,
  parseJson,
  taskStatusLabel,
  taskStatusTone,
  TOOL_NAME_LABEL,
} from "../lib/format";

type PageTab = "visits" | "ibu" | "vaksin" | "referrals" | "eval" | "agent";
type QueueFilter = "all" | "pending" | "approved" | "postponed" | "sent";

/**
 * Halaman aktif disimpan di URL hash (#/ibu, #/vaksin, …) supaya
 * refresh / tombol back-forward / salin link tetap mendarat di
 * halaman yang sama — bukan selalu balik ke dashboard.
 */
const PAGE_TABS: PageTab[] = ["visits", "ibu", "vaksin", "referrals", "eval", "agent"];

function pageFromHash(): PageTab {
  if (typeof location === "undefined") return "visits";
  const h = location.hash.replace(/^#\/?/, "");
  return PAGE_TABS.includes(h as PageTab) ? (h as PageTab) : "visits";
}

/** Label balasan ibu via WhatsApp untuk log komunikasi (kode dari backend). */
const PARENT_REPLY_UI_LABEL: Record<string, string> = {
  "1": "Ibu setuju dikunjungi kader",
  "2": "Ibu akan datang ke posyandu/pustu",
  RESCHEDULE: "Ibu minta jadwal ulang",
  DANGER: "Tanda bahaya — sudah dieskalasikan ke bidan",
};

const QUICK_POSTPONE_REASONS = [
  "Sudah ke bidan mandiri",
  "Sedang di luar kota",
  "Jadwal bulan depan",
];

export default function BidanView(props: { user: PublicUser; onLogout: () => void }) {
  const [data, setData] = createSignal<any>(null);
  const [evalData, setEvalData] = createSignal<any>(null);
  const [page, setPage] = createSignal<PageTab>(pageFromHash());

  function goToPage(next: PageTab) {
    setPage(next);
    const target = `#/${next}`;
    if (typeof location !== "undefined" && location.hash !== target) {
      history.pushState(null, "", target);
    }
  }

  onMount(() => {
    const onHashChange = () => {
      const next = pageFromHash();
      if (next !== page()) setPage(next);
    };
    window.addEventListener("hashchange", onHashChange);
    onCleanup(() => window.removeEventListener("hashchange", onHashChange));
  });
  const [filter, setFilter] = createSignal<QueueFilter>("all");
  const [query, setQuery] = createSignal("");
  const [msg, setMsg] = createSignal("");
  const [err, setErr] = createSignal("");
  const [busy, setBusy] = createSignal(false);
  const [tick, setTick] = createSignal(0);
  const [postponing, setPostponing] = createSignal<string | null>(null);
  const [reason, setReason] = createSignal("");
  const [confirmClose, setConfirmClose] = createSignal(false);
  const [confirmReset, setConfirmReset] = createSignal(false);
  const [showRawTrace, setShowRawTrace] = createSignal(false);
  const [sidebarCollapsed, setSidebarCollapsed] = createSignal(false);
  const [detailTaskId, setDetailTaskId] = createSignal<string | null>(null);

  // Shortcut Esc untuk menutup popup detail kunjungan
  onMount(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && detailTaskId()) {
        setDetailTaskId(null);
        setPostponing(null);
      }
    };
    window.addEventListener("keydown", onKey);
    onCleanup(() => window.removeEventListener("keydown", onKey));
  });
  const [reopenedOnboarding, setReopenedOnboarding] = createSignal(false);
  const [showOnboarding, setShowOnboarding] = createSignal(
    typeof localStorage !== "undefined" && !localStorage.getItem("sigap_onboarded_bidan")
  );

  function closeOnboarding() {
    if (typeof localStorage !== "undefined") localStorage.setItem("sigap_onboarded_bidan", "1");
    setShowOnboarding(false);
    setReopenedOnboarding(false);
  }

  async function reload() {
    setErr("");
    try {
      const [s, ev] = await Promise.all([
        unwrap(api.api.summary.get() as any),
        unwrap(api.api.evaluation.get() as any),
      ]);
      setData(s);
      setEvalData(ev);
    } catch (e: any) {
      setErr(e?.message ?? "Gagal memuat data.");
    }
  }

  createEffect(() => {
    tick();
    reload();
  });

  async function act(fn: () => Promise<unknown>, ok: string) {
    setErr("");
    setMsg("");
    setBusy(true);
    try {
      await fn();
      setMsg(ok);
      setPostponing(null);
      setReason("");
      setConfirmClose(false);
      setConfirmReset(false);
      setTick((n) => n + 1);
    } catch (e: any) {
      setErr(e?.message ?? "Aksi gagal.");
    } finally {
      setBusy(false);
    }
  }

  const tasks = () => (data()?.tasks ?? []) as any[];
  const detailTask = createMemo(() => tasks().find((t) => t.id === detailTaskId()) ?? null);
  const referrals = () => (data()?.referrals ?? []) as any[];
  const messages = () => (data()?.messages ?? []) as any[];

  const counts = createMemo(() => {
    const list = tasks();
    const pending = list.filter((t) => t.status === "PENDING_MIDWIFE_APPROVAL").length;
    const approved = list.filter((t) => t.status === "APPROVED").length;
    const postponed = list.filter((t) => t.status === "DRAFT").length;
    const sent = list.filter((t) => !["PENDING_MIDWIFE_APPROVAL", "APPROVED", "DRAFT"].includes(t.status)).length;
    const done = list.filter((t) => ["COMPLETED", "CLOSED"].includes(t.status)).length;
    return { total: list.length, pending, approved, postponed, sent, done };
  });

  const navItems = createMemo<NavItem[]>(() => [
    { id: "visits", label: "Perlu Kunjungan", icon: <IconVisits />, badge: counts().total },
    { id: "ibu", label: "Data Ibu & Balita", icon: <IconMothers />, badge: data()?.summary?.S },
    { id: "vaksin", label: "Vaksinasi", icon: <IconVaccine />, badge: data()?.immunization_totals?.children_with_missed, warn: (data()?.immunization_totals?.children_with_missed ?? 0) > 0 },
    { id: "referrals", label: "Rujukan", icon: <IconReferral />, badge: referrals().length, warn: (data()?.referral_counts?.pending ?? 0) > 0 },
    { id: "eval", label: "Evaluasi & WA", icon: <IconEval />, badge: messages().length },
    { id: "agent", label: "Jejak Agen", icon: <IconAgent /> },
  ]);

  const filteredTasks = createMemo(() => {
    const f = filter();
    const q = query().trim().toLowerCase();
    let list = tasks();
    if (f === "pending") list = list.filter((t) => t.status === "PENDING_MIDWIFE_APPROVAL");
    else if (f === "approved") list = list.filter((t) => t.status === "APPROVED");
    else if (f === "postponed") list = list.filter((t) => t.status === "DRAFT");
    else if (f === "sent") list = list.filter((t) => !["PENDING_MIDWIFE_APPROVAL", "APPROVED", "DRAFT"].includes(t.status));

    if (!q) return list;
    return list.filter((t) =>
      `${childDisplayName(t)} ${t.mother_name ?? ""} ${t.child_alias ?? ""} ${t.rt_rw ?? ""}`.toLowerCase().includes(q)
    );
  });

  const puskesmasName = () => data()?.posyandu?.puskesmas_name ?? "Puskesmas";

  async function approveAllPending() {
    const pendingList = tasks().filter((t) => t.status === "PENDING_MIDWIFE_APPROVAL");
    if (pendingList.length === 0) return;
    await act(async () => {
      for (const t of pendingList) {
        await unwrap(api.api.tasks({ id: t.id }).approve.post({ action: "APPROVE" }) as any);
      }
    }, `${pendingList.length} anak disetujui.`);
  }

  const pageTitle = () => {
    if (page() === "ibu") return "Data Ibu & Balita";
    if (page() === "vaksin") return "Vaksinasi";
    if (page() === "referrals") return "Rujukan";
    if (page() === "eval") return "Evaluasi & WA";
    if (page() === "agent") return "Jejak Agen";
    return "November 2026";
  };

  return (
    <Show
      when={!showOnboarding()}
      fallback={<OnboardingFlow role="BIDAN" canClose={reopenedOnboarding()} onFinish={closeOnboarding} />}
    >
      <div class={`app-shell ${sidebarCollapsed() ? "collapsed" : ""}`}>
        <Sidebar
          user={props.user}
          items={navItems()}
          activeId={page()}
          collapsed={sidebarCollapsed()}
          onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
          onSelect={(id) => goToPage(id as PageTab)}
          onHelp={() => {
            setReopenedOnboarding(true);
            setShowOnboarding(true);
          }}
          onLogout={props.onLogout}
        />

      <main class="main-area">
        <div class="page-header">
          <h1>{pageTitle()}</h1>
          <Show when={page() === "visits" && data()}>
            {(d) => (
              <div class="header-actions">
                <Show when={counts().pending > 0}>
                  <button class="btn btn-outline" disabled={busy()} onClick={approveAllPending}>
                    Setujui semua ({counts().pending})
                  </button>
                </Show>
                <Show when={counts().approved === 0 && counts().pending > 0}>
                  <span class="small muted" style={{ "max-width": "230px", "text-align": "right" }}>
                    Setujui kunjungan dulu — kirim ke kader aktif setelah ada yang disetujui
                  </span>
                </Show>
                <button
                  class="btn"
                  disabled={busy() || counts().approved === 0}
                  title={counts().approved === 0 ? "Belum ada tugas yang disetujui bidan untuk dikirim" : "Kirim tugas yang sudah disetujui ke kader dan WhatsApp ke ibu"}
                  onClick={() =>
                    act(
                      async () => unwrap(api.api.cycles({ id: d().cycle.id }).dispatch.post() as any),
                      `${counts().approved} tugas dikirim ke kader. Kader & ibu menerima WhatsApp.`
                    )
                  }
                >
                  {counts().approved > 0 ? `Kirim ${counts().approved} tugas ke kader` : "Belum ada yang bisa dikirim"}
                </button>
              </div>
            )}
          </Show>
        </div>

        <Show when={page() === "visits"}>
          <p class="small muted" style={{ "margin": "-10px 0 16px" }}>
            Alurnya: <b>1.</b> Bidan menyetujui kunjungan → <b>2.</b> Klik kirim: kader menerima tugas & ibu menerima WhatsApp dari nomor kader/posyandu (Baileys) → <b>3.</b> Kader berkunjung, ibu membalas via WhatsApp bila perlu. Tidak ada yang terkirim sebelum bidan menyetujui.
          </p>
        </Show>

        <Show when={err()}>
          <div class="alert alert-err">
            <img src={mascotAngry} alt="" class="alert-mascot" width="38" height="38" />
            <span>{err()}</span>
            <button class="alert-close" onClick={() => setErr("")}>×</button>
          </div>
        </Show>
        <Show when={msg()}>
          <div class="alert alert-ok">
            <img src={mascotHeiyaa} alt="" class="alert-mascot" width="38" height="38" />
            <span>{msg()}</span>
            <button class="alert-close" onClick={() => setMsg("")}>×</button>
          </div>
        </Show>

        <Show when={data()} fallback={<div class="muted">Memuat…</div>}>
          {(d) => (
            <>
              {/* PAGE 1: PERLU KUNJUNGAN */}
              <Show when={page() === "visits"}>
                <Show when={d().summary}>
                  {(s) => (
                    <section class="kpi-grid" aria-label="Ringkasan bulan ini">
                      <div class="kpi-card hero">
                        <div class="kpi-top">
                          <div class="kpi-label">Perlu Kunjungan</div>
                          <span class="kpi-corner"><IconArrowUpRight /></span>
                        </div>
                        <div class="kpi-value num">{counts().total}</div>
                        <div class="kpi-sub">{counts().pending} menunggu persetujuan</div>
                      </div>
                      <div class="kpi-card">
                        <div class="kpi-top">
                          <div class="kpi-label">Sasaran (S)</div>
                          <span class="kpi-corner"><IconArrowUpRight /></span>
                        </div>
                        <div class="kpi-value num">{s().S}</div>
                        <div class="kpi-sub num">Buku KIA {s().K}</div>
                      </div>
                      <div class="kpi-card">
                        <div class="kpi-top">
                          <div class="kpi-label">Ditimbang (D)</div>
                          <span class="kpi-corner"><IconArrowUpRight /></span>
                        </div>
                        <div class="kpi-value num">{s().D}</div>
                        <div class="kpi-sub num">D/S {s().dPerS}%</div>
                      </div>
                      <div class="kpi-card">
                        <div class="kpi-top">
                          <div class="kpi-label">Berat Naik (N)</div>
                          <span class="kpi-corner"><IconArrowUpRight /></span>
                        </div>
                        <div class="kpi-value num">{s().N}</div>
                        <div class="kpi-sub num">N/D {s().nPerD}%</div>
                      </div>
                    </section>
                  )}
                </Show>

                <div class="toolbar">
                  <input
                    class="search-input"
                    type="text"
                    placeholder="Cari nama anak, nama ibu, atau RT…"
                    value={query()}
                    onInput={(e) => setQuery(e.currentTarget.value)}
                  />
                </div>

                <div class="filter-row">
                  <For each={[
                    ["all", `Semua (${counts().total})`],
                    ["pending", `Menunggu (${counts().pending})`],
                    ["approved", `Siap Kirim (${counts().approved})`],
                    ["postponed", `Ditunda (${counts().postponed})`],
                    ["sent", `Terkirim (${counts().sent})`],
                  ] as const}>
                    {([f, label]) => (
                      <button class={`pill-btn ${filter() === f ? "active" : ""}`} onClick={() => setFilter(f)}>
                        {label}
                      </button>
                    )}
                  </For>
                </div>

                <div class="list-card">
                  <For each={filteredTasks()}>
                    {(t: any) => (
                      <div class="list-row">
                        <div class="list-row-main">
                          <button
                            type="button"
                            class="row-link"
                            onClick={() => setDetailTaskId(t.id)}
                          >
                            <BabyAvatar child={t} size={48} />
                            <div style={{ "min-width": "0" }}>
                              <div class="row-title">
                                <span>{childDisplayName(t)}</span>
                              </div>
                              <div class="row-sub">
                                {motherLabel(t)} · {ageLabel(t.date_of_birth)} · {t.rt_rw}
                              </div>
                            </div>
                          </button>

                          <div class="row-actions">
                            <span class={`chip chip-${taskStatusTone(t.status)}`}>{taskStatusLabel(t.status)}</span>
                            <Show when={t.status === "PENDING_MIDWIFE_APPROVAL"}>
                              <button
                                class="btn btn-sm"
                                disabled={busy()}
                                onClick={() =>
                                  act(
                                    () => unwrap(api.api.tasks({ id: t.id }).approve.post({ action: "APPROVE" }) as any),
                                    `${childDisplayName(t)} disetujui.`
                                  )
                                }
                              >
                                Setujui
                              </button>
                              <button
                                class="btn btn-outline btn-sm"
                                disabled={busy()}
                                onClick={() => {
                                  setDetailTaskId(t.id);
                                  setPostponing(t.id);
                                  setReason("");
                                }}
                              >
                                Tunda
                              </button>
                            </Show>
                          </div>
                        </div>
                      </div>
                    )}
                  </For>
                  <Show when={filteredTasks().length === 0}>
                    <div class="empty-state">
                      <img src={mascotWonder} alt="" class="mascot-img" width="96" height="96" />
                      <div class="muted">Tidak ada nama yang cocok.</div>
                    </div>
                  </Show>
                </div>

                {/* POPUP DETAIL KUNJUNGAN IBU */}
                <Show when={detailTask()}>
                  {(t) => (
                    <div
                      class="modal-backdrop"
                      role="dialog"
                      aria-modal="true"
                      onClick={(e) => {
                        if (e.target === e.currentTarget) {
                          setDetailTaskId(null);
                          setPostponing(null);
                        }
                      }}
                    >
                      <div class="modal-card">
                        <div style={{ display: "flex", "justify-content": "space-between", "align-items": "flex-start", gap: "12px", "margin-bottom": "12px" }}>
                          <div>
                            <div class="onboard-tag" style={{ "margin-bottom": "4px" }}>
                              {motherLabel(t())} · {t().rt_rw}
                            </div>
                            <h2 style={{ margin: 0 }}>{childDisplayName(t())}</h2>
                            <div class="small muted">Usia {ageLabel(t().date_of_birth)}</div>
                          </div>
                          <span class={`chip chip-${taskStatusTone(t().status)}`}>{taskStatusLabel(t().status)}</span>
                        </div>

                        <div class="monitor-box" style={{ "margin-bottom": "16px" }}>
                          <div class="monitor-section-title" style={{ "margin-bottom": "6px" }}>Apa yang terjadi</div>
                          <ul style={{ margin: 0, "padding-left": "18px", color: "var(--ink-soft)" }}>
                            <For each={parseJson(t().reason_flags)}>
                              {(f: any) => <li style={{ "margin-bottom": "4px" }}>{f.detail}</li>}
                            </For>
                          </ul>
                          <Show when={t().postponement_reason}>
                            <div class="small" style={{ "margin-top": "8px", color: "var(--amber)" }}>
                              Alasan ditunda: <b>{t().postponement_reason}</b>
                            </div>
                          </Show>
                        </div>

                        <Show when={postponing() === t().id}>
                          <div style={{ "margin-bottom": "16px" }}>
                            <div class="quick-reasons">
                              <For each={QUICK_POSTPONE_REASONS}>
                                {(qr) => (
                                  <button type="button" class="quick-chip" onClick={() => setReason(qr)}>
                                    {qr}
                                  </button>
                                )}
                              </For>
                            </div>
                            <div class="postpone-row">
                              <input
                                type="text"
                                placeholder="Alasan penundaan…"
                                value={reason()}
                                onInput={(e) => setReason(e.currentTarget.value)}
                              />
                              <button
                                class="btn btn-rose btn-sm"
                                disabled={busy() || !reason().trim()}
                                onClick={() =>
                                  act(
                                    () =>
                                      unwrap(
                                        api.api.tasks({ id: t().id }).approve.post({
                                          action: "POSTPONE",
                                          reason: reason(),
                                        }) as any
                                      ),
                                    `${childDisplayName(t())} ditunda.`
                                  )
                                }
                              >
                                Simpan
                              </button>
                            </div>
                          </div>
                        </Show>

                        <div style={{ display: "flex", "justify-content": "flex-end", gap: "8px", "flex-wrap": "wrap" }}>
                          <Show when={t().status === "PENDING_MIDWIFE_APPROVAL"}>
                            <Show when={postponing() !== t().id}>
                              <button
                                class="btn btn-outline btn-sm"
                                disabled={busy()}
                                onClick={() => {
                                  setPostponing(t().id);
                                  setReason("");
                                }}
                              >
                                Tunda
                              </button>
                            </Show>
                            <button
                              class="btn btn-sm"
                              disabled={busy()}
                              onClick={() =>
                                act(
                                  () => unwrap(api.api.tasks({ id: t().id }).approve.post({ action: "APPROVE" }) as any),
                                  `${childDisplayName(t())} disetujui.`
                                )
                              }
                            >
                              Setujui Kunjungan
                            </button>
                          </Show>
                          <Show when={t().status === "DRAFT"}>
                            <button
                              class="btn btn-sm"
                              disabled={busy()}
                              onClick={() =>
                                act(
                                  () => unwrap(api.api.tasks({ id: t().id }).approve.post({ action: "APPROVE" }) as any),
                                  `${childDisplayName(t())} diaktifkan kembali.`
                                )
                              }
                            >
                              Setujui Kembali
                            </button>
                          </Show>
                          <span class="small muted" style={{ "margin-right": "auto" }}>Tekan <b>Esc</b> untuk menutup</span>
                          <button
                            class="btn btn-outline btn-sm"
                            onClick={() => {
                              setDetailTaskId(null);
                              setPostponing(null);
                            }}
                          >
                            Tutup
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </Show>
              </Show>

              {/* PAGE 1B: DATA IBU & BALITA */}
              <Show when={page() === "ibu"}>
                <IbuMonitorView
                  puskesmasName={puskesmasName()}
                  onOpenReferrals={() => goToPage("referrals")}
                  onOpenVaccines={() => goToPage("vaksin")}
                />
              </Show>

              {/* PAGE 1C: VAKSINASI */}
              <Show when={page() === "vaksin"}>
                <VaksinView />
              </Show>

              {/* PAGE 2: RUJUKAN — alur & transisi dihitung backend (domain/referral.ts) */}
              <Show when={page() === "referrals"}>
                <ReferralsView
                  referrals={referrals()}
                  counts={d().referral_counts}
                  busy={busy()}
                  onDecide={(id, decision) => {
                    const r = referrals().find((x) => x.id === id);
                    void act(
                      () => unwrap(api.api.referrals({ id }).decide.post({ decision }) as any),
                      decision === "APPROVE"
                        ? `Rujukan ${r ? childDisplayName(r) : "anak"} disetujui — lanjut kirim ke ${puskesmasName()}.`
                        : `Rujukan ${r ? childDisplayName(r) : "anak"} ditolak.`
                    );
                  }}
                  onSend={(id) => {
                    const r = referrals().find((x) => x.id === id);
                    void act(
                      () => unwrap((api.api as any).referrals({ id }).send.post() as any),
                      `Rujukan ${r ? childDisplayName(r) : "anak"} dikirim ke ${puskesmasName()}.`
                    );
                  }}
                  onResolve={(id, notes) => {
                    const r = referrals().find((x) => x.id === id);
                    void act(
                      () => unwrap((api.api as any).referrals({ id }).resolve.post({ notes }) as any),
                      `Rujukan ${r ? childDisplayName(r) : "anak"} ditandai selesai ditangani.`
                    );
                  }}
                />
              </Show>

              {/* PAGE 3: EVALUASI & WA */}
              <Show when={page() === "eval"}>
                <div class="split-2">
                  <div>
                    <div class="panel">
                      <h2>Hasil Kunjungan</h2>
                      <Show when={evalData()}>
                        {(ev) => (
                          <>
                            <div style={{ display: "flex", gap: "8px", "flex-wrap": "wrap", "margin-bottom": "14px" }}>
                              <For each={ev().counts ?? []}>
                                {(c: any) => (
                                  <span class={`chip chip-${taskStatusTone(c.status)}`}>
                                    {taskStatusLabel(c.status)}: {c.n}
                                  </span>
                                )}
                              </For>
                            </div>
                            <Show
                              when={(ev().outcomes ?? []).length > 0}
                              fallback={
                                <div class="empty-state" style={{ padding: "12px" }}>
                                  <img src={mascotTired} alt="" class="mascot-img" width="72" height="72" />
                                  <div class="muted">Belum ada laporan dari kader.</div>
                                </div>
                              }
                            >
                              <For each={ev().outcomes ?? []}>
                                {(o: any) => (
                                  <div style={{ display: "flex", "justify-content": "space-between", padding: "8px 0", "border-bottom": "1px solid var(--line)" }}>
                                    <span>{outcomeLabel(o.outcome_code)}</span>
                                    <strong class="num">{o.n}</strong>
                                  </div>
                                )}
                              </For>
                            </Show>
                          </>
                        )}
                      </Show>
                    </div>

                    <div class="panel">
                      <h2>Komunikasi WhatsApp</h2>
                      <p class="small muted" style={{ margin: "0 0 10px" }}>
                        Terkirim dari nomor kader/posyandu via Baileys (atau tercatat sebagai simulasi bila WA/non-nomor belum aktif). Balasan ibu tampil di sini dan diteruskan ke bidan/kader.
                      </p>
                      <Show
                        when={messages().length > 0}
                        fallback={
                          <div class="empty-state" style={{ padding: "12px" }}>
                            <img src={mascotHaha} alt="" class="mascot-img" width="72" height="72" />
                            <div class="muted">Belum ada pesan terkirim.</div>
                          </div>
                        }
                      >
                        <For each={messages()}>
                          {(m: any) => (
                            <div class="msg-item">
                              <div style={{ display: "flex", "justify-content": "space-between", "margin-bottom": "4px" }}>
                                <strong>
                                  {m.recipient_type === "KADER" ? "Ke Kader" : `Ke ${m.recipient_pseudonym ?? "Ibu"}`}
                                </strong>
                                <span class={`chip ${m.reply_code === "DANGER" ? "chip-red" : "chip-teal"}`}>
                                  {m.channel === "WHATSAPP_BAILEYS" ? "Terkirim via WhatsApp" : m.status === "SENT" ? "Terkirim" : "Tercatat (simulasi)"}
                                </span>
                              </div>
                              <div class="small muted">{m.rendered_body}</div>
                              <Show when={m.reply_code}>
                                <div class="small" style={{ "margin-top": "6px" }}>
                                  <b>Balasan ibu:</b> {PARENT_REPLY_UI_LABEL[m.reply_code] ?? m.reply_code}
                                  <Show when={m.reply_at}> <span class="muted num">· {fmtDateOnly(m.reply_at)}</span></Show>
                                </div>
                              </Show>
                            </div>
                          )}
                        </For>
                      </Show>
                    </div>
                  </div>

                  <aside>
                    <div class="panel">
                      <h2>Siklus</h2>
                      <Show
                        when={confirmClose()}
                        fallback={
                          <button
                            class="btn btn-lg"
                            disabled={busy() || d().cycle?.status === "CLOSED"}
                            onClick={() => setConfirmClose(true)}
                          >
                            {d().cycle?.status === "CLOSED" ? "Siklus Ditutup" : "Tutup Siklus"}
                          </button>
                        }
                      >
                        <div style={{ display: "flex", gap: "8px" }}>
                          <button
                            class="btn btn-amber btn-sm"
                            disabled={busy()}
                            onClick={() =>
                              act(async () => unwrap(api.api.cycles({ id: d().cycle.id }).close.post() as any), "Siklus ditutup.")
                            }
                          >
                            Ya, Tutup
                          </button>
                          <button class="btn btn-outline btn-sm" onClick={() => setConfirmClose(false)}>Batal</button>
                        </div>
                      </Show>

                      <div style={{ "margin-top": "16px", "padding-top": "16px", "border-top": "1px solid var(--line)" }}>
                        <Show
                          when={confirmReset()}
                          fallback={
                            <button class="btn btn-outline btn-sm" onClick={() => setConfirmReset(true)}>
                              Reset Demo
                            </button>
                          }
                        >
                          <div style={{ display: "flex", gap: "8px" }}>
                            <button
                              class="btn btn-rose btn-sm"
                              disabled={busy()}
                              onClick={() =>
                                act(async () => unwrap(api.api.demo.reset.post() as any), "Demo direset.")
                              }
                            >
                              Konfirmasi Reset
                            </button>
                            <button class="btn btn-outline btn-sm" onClick={() => setConfirmReset(false)}>Batal</button>
                          </div>
                        </Show>
                      </div>
                    </div>
                  </aside>
                </div>
              </Show>

              {/* PAGE 4: JEJAK AGEN — langkah agen diterjemahkan backend (domain/agentTrace.ts) */}
              <Show when={page() === "agent"}>
                <div class="panel">
                  <div style={{ display: "flex", "justify-content": "space-between", "align-items": "flex-start", gap: "12px", "margin-bottom": "6px" }}>
                    <h2 style={{ margin: 0 }}>Apa yang agen kerjakan?</h2>
                    <span class="chip chip-teal" title={d().agentRun?.mode === "DETERMINISTIC_FALLBACK" ? "Aturan kode yang tetap dan bisa diaudit — hasil yang sama untuk data yang sama" : "Model bahasa yang memanggil tool domain"}>
                      {d().agentRun?.mode === "DETERMINISTIC_FALLBACK" ? "Mode deterministik" : "Mode LLM"}
                    </span>
                  </div>
                  <p class="small muted" style={{ margin: "0 0 8px" }}>
                    Agen adalah pekerja back-office: ia menyusun daftar dari data register, <b>bidan yang memutuskan</b>.
                    Berikut jejak pindaian periode ini, langkah demi langkah:
                  </p>

                  <For each={d().toolCalls ?? []}>
                    {(tc: any, i) => {
                      const out = parseJson(tc.output_summary) ?? {};
                      return (
                        <div class="trace-step">
                          <span class="trace-step-dot" aria-hidden="true">✓</span>
                          <div style={{ flex: "1", "min-width": "0" }}>
                            <div style={{ display: "flex", gap: "8px", "align-items": "baseline", "flex-wrap": "wrap" }}>
                              <strong>{tc.step?.title ?? TOOL_NAME_LABEL[tc.tool_name] ?? tc.tool_name}</strong>
                              <span class="small muted num">Langkah {i() + 1}</span>
                            </div>
                            <Show when={tc.step?.description}>
                              <p class="small" style={{ margin: "4px 0 0", color: "var(--ink-soft)" }}>{tc.step.description}</p>
                            </Show>
                            <Show when={(tc.step?.facts ?? []).length > 0}>
                              <div class="trace-facts">
                                <For each={tc.step.facts}>
                                  {(f: any) => <span class="chip chip-teal num">{f.label}: <b>{f.value}</b></span>}
                                </For>
                              </div>
                            </Show>
                            <Show when={showRawTrace()}>
                              <div class="small muted" style={{ "font-family": "monospace", "margin-top": "6px" }}>
                                {tc.tool_name}() · {Object.entries(out).map(([k, v]) => `${k}: ${v}`).join(" · ")}
                              </div>
                            </Show>
                          </div>
                        </div>
                      );
                    }}
                  </For>

                  <div style={{ "margin-top": "14px" }}>
                    <button class="btn btn-outline btn-sm" onClick={() => setShowRawTrace(!showRawTrace())}>
                      {showRawTrace() ? "Sembunyikan detail teknis" : "Detail teknis"}
                    </button>
                  </div>
                </div>

                <div class="split-2">
                  <div class="panel">
                    <h2>Kenapa anak masuk daftar?</h2>
                    <p class="small muted" style={{ "margin-top": "0", "margin-bottom": "10px" }}>
                      Sebaran alasan pindaian di antara tugas kunjungan siklus ini (dihitung server dari alasan tiap tugas):
                    </p>
                    <Show
                      when={(d().flag_breakdown ?? []).length > 0}
                      fallback={
                        <div class="empty-state" style={{ padding: "12px" }}>
                          <img src={mascotCalm} alt="" class="mascot-img" width="72" height="72" />
                          <div class="muted">Tidak ada alasan terdeteksi pada siklus ini.</div>
                        </div>
                      }
                    >
                      <For each={d().flag_breakdown ?? []}>
                        {(f: any) => (
                          <div style={{ display: "flex", "justify-content": "space-between", padding: "8px 0", "border-bottom": "1px solid var(--line)" }}>
                            <span>{f.label}</span>
                            <strong class="num">{f.count} anak</strong>
                          </div>
                        )}
                      </For>
                    </Show>
                    <Show when={d().summary}>
                      {(s) => (
                        <p class="small muted" style={{ "margin-top": "12px", "margin-bottom": 0 }}>
                          Konteks bulan ini (SKDN): <span class="num">S {s().S} · K {s().K} · D {s().D} · N {s().N}</span> — detailnya di kartu ringkasan Perlu Kunjungan.
                        </p>
                      )}
                    </Show>
                  </div>

                  <div>
                    <div class="panel">
                      <h2>Yang TIDAK dilakukan agen sendiri</h2>
                      <ul class="guardrail-list small">
                        <li><b>Menyetujui antrean</b> — semua tugas menunggu keputusan bidan di Perlu Kunjungan.</li>
                        <li><b>Mengirim tugas/pesan</b> — server menolak dispatch sebelum bidan menyetujui; tidak ada WA yang terkirim diam-diam.</li>
                        <li><b>Menentukan status gizi</b> — penanda BGM hanya ditandai untuk diverifikasi bidan, bukan diagnosis sistem.</li>
                        <li><b>Memutuskan rujukan</b> — agen menyiapkan kandidatnya, keputusan dan pengiriman ke Puskesmas ada di menu Rujukan.</li>
                      </ul>
                    </div>

                    <div class="panel">
                      <h2>Siapa melakukan apa</h2>
                      <Show
                        when={(d().audit_trail ?? []).length > 0}
                        fallback={<p class="muted small" style={{ margin: 0 }}>Belum ada jejak audit.</p>}
                      >
                        <For each={d().audit_trail ?? []}>
                          {(a: any) => (
                            <div class="trace-item">
                              <span class={`chip ${a.actor_label === "Bidan" ? "chip-teal" : a.actor_label === "Agen" ? "chip-violet" : a.actor_label === "Kader" ? "chip-green" : "chip-grey"}`}>
                                {a.actor_label}
                              </span>
                              <div style={{ flex: "1", "min-width": "0" }}>
                                <div class="small">{a.action_label}</div>
                                <Show when={a.decision_reason}>
                                  <div class="small muted">“{a.decision_reason}”</div>
                                </Show>
                              </div>
                              <span class="small muted num">{fmtDateOnly(a.created_at)}</span>
                            </div>
                          )}
                        </For>
                      </Show>
                    </div>
                  </div>
                </div>
              </Show>
            </>
          )}
        </Show>
      </main>
      </div>
    </Show>
  );
}
