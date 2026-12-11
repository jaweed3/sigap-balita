import { For, Show } from "solid-js";
import { api, unwrap } from "../../api";
import BabyAvatar from "../../components/BabyAvatar";
import { IconAgent, IconArrowUpRight, IconBot, IconUsers, FlagIcon } from "../../components/Icons";
import mascotWonder from "../../assets/mascot-wonder.png"; // berpikir/mencari — daftar tanpa hasil
import { ageLabel, childDisplayName, FLAG_LABELS, motherLabel, parseJson, taskStatusLabel, taskStatusTone } from "../../lib/format";
import { playApprove } from "../../lib/sfx";
import type { ActFn, QueueFilter, TaskCounts } from "./types";

/** Warna meter prioritas tugas dari skor agen. */
function prioColor(score: number): string {
  return score >= 45 ? "var(--rose)" : score >= 25 ? "var(--terracotta)" : "var(--amber)";
}

interface VisitsPageProps {
  data: any;
  counts: TaskCounts;
  tasks: any[];
  filter: QueueFilter;
  query: string;
  busy: boolean;
  act: ActFn;
  onFilterChange: (filter: QueueFilter) => void;
  onQueryChange: (query: string) => void;
  onOpenTask: (taskId: string) => void;
  onPostponeRequest: (task: any) => void;
  onGoToAgent: () => void;
}

/** Halaman Perlu Kunjungan: KPI, ringkasan agen, toolbar, dan antrean tugas. */
export default function VisitsPage(props: VisitsPageProps) {
  const data = () => props.data;
  const counts = () => props.counts;
  const filteredTasks = () => props.tasks;
  const filter = () => props.filter;
  const query = () => props.query;
  const busy = () => props.busy;
  const act = props.act;

  return (
    <>
      <Show when={data().summary}>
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

      {/* Ringkasan eksekutif agen di layar utama: before–after siklus, prioritas mendesak,
          RT paling drop, dan beban kader — bidan langsung diarahkan ke antrean persetujuan. */}
      <Show when={data().agentRun && data().agent_brief}>
        {(brief) => (
          <div style={{ "margin-bottom": "14px" }}>
            <div class="agent-strip" style={{ "margin-bottom": "10px" }}>
              <span class="agent-strip-icon"><IconBot size={21} /></span>
              <div style={{ flex: "1", "min-width": "220px" }}>
                <strong>Ringkasan agen</strong>
                <span class="small muted"> · periode <span class="num">{brief().period}</span></span>
                <div class="small" style={{ "margin-top": "3px" }}>
                  <span class="num">
                    {brief().tasks_total} anak terflag
                    <Show when={brief().previous}> (sebelumnya <span class="num">{brief().previous.tasks_total}</span> pada <span class="num">{brief().previous.period}</span>)</Show>
                    {" · "}SKDN D/S {brief().summary?.dPerS ?? "—"}%
                    <Show when={brief().previous?.summary}> (sebelumnya <span class="num">{brief().previous.summary.dPerS ?? "—"}%</span>)</Show>
                    {" · "}<span class="num">{brief().pending}</span> menunggu keputusanmu
                  </span>
                  <Show when={brief().rt_drop}>
                    {(rd) => <div class="small" style={{ color: "var(--amber)", "font-weight": 600, "margin-top": "2px" }}>Cakupan timbang paling turun di {rd().rt_rw}: <span class="num">{rd().rate_prev}% → {rd().rate_now}%</span></div>}
                  </Show>
                </div>
              </div>
              <button type="button" class="btn btn-outline btn-sm" onClick={props.onGoToAgent}>
                Jejak
              </button>
              <button
                type="button"
                class="btn btn-sm"
                disabled={busy()}
                title="Jalankan ulang pindaian agen atas data impor terakhir"
                onClick={() =>
                  act(
                    async () => unwrap(api.api.agent.run.post({ period: data().cycle.period_label }) as any),
                    "Agen selesai memindai. Antrean kunjungan baru menunggu persetujuan bidan."
                  )
                }
              >
                <IconAgent /> Jalankan ulang
              </button>
            </div>

            <Show when={(brief().top_priorities ?? []).length > 0}>
              <div style={{ display: "flex", "align-items": "center", gap: "8px", "flex-wrap": "wrap", "margin-bottom": "10px" }}>
                <span class="small muted" style={{ "font-weight": 700 }}>Prioritas mendesak:</span>
                <For each={brief().top_priorities}>
                  {(p: any) => (
                    <button type="button" class="exec-top-btn" title={p.context_line} onClick={() => props.onOpenTask(p.task_id)}>
                      <span class="prio-meter"><span style={{ width: `${Math.min(100, p.priority_score)}%`, background: prioColor(p.priority_score) }} /></span>
                      <span>{childDisplayName(p)} · {p.rt_rw} · <span class="num">{p.priority_score}</span></span>
                    </button>
                  )}
                </For>
              </div>
            </Show>

            <Show when={(brief().rt_load ?? []).length > 0}>
              <div style={{ display: "flex", "align-items": "center", gap: "8px", "flex-wrap": "wrap" }}>
                <span class="small muted" style={{ "font-weight": 700, display: "inline-flex", "align-items": "center", gap: "5px" }}><IconUsers size={15} /> Pembagian kader:</span>
                <For each={brief().rt_load}>
                  {(r: any) => (
                    <span class={`reason-chip ${r.suggestion ? "rose" : ""}`} title={r.suggestion ?? undefined}>
                      {r.rt_rw} · <span class="num">{r.pending}</span> tugas{r.kader_label ? ` · ${r.kader_label}` : ""}
                    </span>
                  )}
                </For>
              </div>
              <For each={(brief().rt_load ?? []).filter((r: any) => r.suggestion)}>
                {(r: any) => <div class="small" style={{ color: "var(--amber)", "font-weight": 600, "margin-top": "5px" }}>{r.suggestion}.</div>}
              </For>
            </Show>
          </div>
        )}
      </Show>

      <div class="toolbar">
        <input
          class="search-input"
          type="text"
          placeholder="Cari nama anak, nama ibu, atau RT…"
          value={query()}
          onInput={(e) => props.onQueryChange(e.currentTarget.value)}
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
            <button class={`pill-btn ${filter() === f ? "active" : ""}`} onClick={() => props.onFilterChange(f)}>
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
                  onClick={() => props.onOpenTask(t.id)}
                >
                  <BabyAvatar child={t} size={48} />
                  <div style={{ "min-width": "0" }}>
                    <div class="row-title">
                      <span>{childDisplayName(t)}</span>
                    </div>
                    <div class="row-sub">
                      {motherLabel(t)} · {ageLabel(t.date_of_birth)} · {t.rt_rw}
                    </div>
                    <Show when={t.context_line}>
                      <div class="small" style={{ "margin-top": "6px", color: "var(--ink-soft)", "max-width": "560px" }}>{t.context_line}</div>
                    </Show>
                    <Show when={parseJson(t.reason_flags)?.length}>
                      <div class="reason-chips">
                        <For each={(parseJson(t.reason_flags) as any[]).filter((f: any) => f.code !== "AGE_UNDER_12MO").slice(0, 3)}>
                          {(f: any) => (
                            <span class={`reason-chip ${f.code === "SOURCE_MARKER_BGM" ? "rose" : ""}`}>
                              <FlagIcon code={f.code} size={13} />
                              {FLAG_LABELS[f.code] ?? f.code}
                            </span>
                          )}
                        </For>
                      </div>
                    </Show>
                  </div>
                </button>

                <div class="row-actions">
                  <Show when={t.priority_score}>
                    <span style={{ display: "inline-flex", "align-items": "center", gap: "6px" }} title={`Skor prioritas agen: ${t.priority_score}`}>
                      <span class="prio-meter"><span style={{ width: `${Math.min(100, t.priority_score)}%`, background: prioColor(t.priority_score) }} /></span>
                      <span class="small muted num">{t.priority_score}</span>
                    </span>
                  </Show>
                  <span class={`chip chip-${taskStatusTone(t.status)}`}>{taskStatusLabel(t.status)}</span>
                  <Show when={t.status === "PENDING_MIDWIFE_APPROVAL"}>
                    <button
                      class="btn btn-sm"
                      disabled={busy()}
                      onClick={() => {
                        playApprove();
                        act(
                          () => unwrap(api.api.tasks({ id: t.id }).approve.post({ action: "APPROVE" }) as any),
                          `${childDisplayName(t)} disetujui.`
                        );
                      }}
                    >
                      Setujui
                    </button>
                    <button
                      class="btn btn-outline btn-sm"
                      disabled={busy()}
                      onClick={() => props.onPostponeRequest(t)}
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
    </>
  );
}
