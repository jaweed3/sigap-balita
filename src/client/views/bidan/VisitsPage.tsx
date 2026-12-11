import { createMemo, For, Show } from "solid-js";
import { api, unwrap } from "../../api";
import BabyAvatar from "../../components/BabyAvatar";
import { FlagIcon } from "../../components/Icons";
import mascotWonder from "../../assets/mascot-wonder.webp"; // berpikir/mencari — daftar tanpa hasil
import {
  ageLabel,
  childDisplayName,
  FLAG_LABELS,
  motherLabel,
  parseJson,
  taskStatusLabel,
  taskStatusTone,
} from "../../lib/format";
import { playApprove } from "../../lib/sfx";
import { topPriorityIds } from "./selectors";
import type { ActFn, QueueFilter, TaskCounts } from "./types";

/** Warna meter prioritas tugas dari skor agen. */
function prioColor(score: number): string {
  return score >= 45
    ? "var(--rose)"
    : score >= 25
      ? "var(--terracotta)"
      : "var(--amber)";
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
}

/**
 * Halaman Perlu Kunjungan: SATU pekerjaan — menyetujui/menunda antrean.
 * Search + filter pills satu baris, lalu daftar tugas (sudah terurut skor
 * prioritas dari server; tiga teratas berstatus Menunggu diberi aksen).
 * Semua urusan agen tinggal di Pindaian Agen — halaman ini tidak memuat
 * ringkasan agen, tidak menjalankan agen, tidak menghitung prioritas.
 */
export default function VisitsPage(props: VisitsPageProps) {
  const counts = () => props.counts;
  const filteredTasks = () => props.tasks;
  const filter = () => props.filter;
  const query = () => props.query;
  const busy = () => props.busy;
  const act = props.act;
  const topIds = createMemo(() => topPriorityIds(props.tasks));

  return (
    <>
      <div class="search-filterbar">
        <input
          class="search-input"
          type="text"
          placeholder="Cari nama anak, nama ibu, atau RT…"
          value={query()}
          onInput={(e) => props.onQueryChange(e.currentTarget.value)}
        />
        <div class="filter-row">
          <For
            each={
              [
                ["all", `Semua (${counts().total})`],
                ["pending", `Menunggu (${counts().pending})`],
                ["approved", `Siap Kirim (${counts().approved})`],
                ["postponed", `Ditunda (${counts().postponed})`],
                ["sent", `Terkirim (${counts().sent})`],
              ] as const
            }
          >
            {([f, label]) => (
              <button
                class={`pill-btn ${filter() === f ? "active" : ""}`}
                onClick={() => props.onFilterChange(f)}
              >
                {label}
              </button>
            )}
          </For>
        </div>
      </div>

      <div class="list-card">
        <For each={filteredTasks()}>
          {(t: any) => (
            <div class={`list-row ${topIds().has(t.id) ? "priority-top" : ""}`}>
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
                      <div
                        class="small"
                        style={{
                          "margin-top": "6px",
                          color: "var(--ink-soft)",
                          "max-width": "560px",
                        }}
                      >
                        {t.context_line}
                      </div>
                    </Show>
                    <Show when={parseJson(t.reason_flags)?.length}>
                      <div class="reason-chips">
                        <For
                          each={(parseJson(t.reason_flags) as any[])
                            .filter((f: any) => f.code !== "AGE_UNDER_12MO")
                            .slice(0, 3)}
                        >
                          {(f: any) => (
                            <span
                              class={`reason-chip ${f.code === "SOURCE_MARKER_BGM" ? "rose" : ""}`}
                            >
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
                  <Show when={topIds().has(t.id)}>
                    <span class="reason-chip rose">Prioritas tertinggi</span>
                  </Show>
                  <Show when={t.priority_score}>
                    <span
                      style={{
                        display: "inline-flex",
                        "align-items": "center",
                        gap: "6px",
                      }}
                      title={`Skor prioritas agen: ${t.priority_score}`}
                    >
                      <span class="prio-meter">
                        <span
                          style={{
                            width: `${Math.min(100, t.priority_score)}%`,
                            background: prioColor(t.priority_score),
                          }}
                        />
                      </span>
                      <span class="small muted num">{t.priority_score}</span>
                    </span>
                  </Show>
                  <span class={`chip chip-${taskStatusTone(t.status)}`}>
                    {taskStatusLabel(t.status)}
                  </span>
                  <Show when={t.status === "PENDING_MIDWIFE_APPROVAL"}>
                    <button
                      class="btn btn-sm"
                      disabled={busy()}
                      onClick={() => {
                        playApprove();
                        act(
                          () =>
                            unwrap(
                              api.api
                                .tasks({ id: t.id })
                                .approve.post({ action: "APPROVE" }) as any,
                            ),
                          `${childDisplayName(t)} disetujui.`,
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
            <img
              src={mascotWonder}
              alt=""
              class="mascot-img"
              width="96"
              height="96"
            />
            <div class="muted">Tidak ada nama yang cocok.</div>
          </div>
        </Show>
      </div>
    </>
  );
}
