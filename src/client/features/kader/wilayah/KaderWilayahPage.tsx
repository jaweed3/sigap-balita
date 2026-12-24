import { createSignal, For, onCleanup, Show } from "solid-js";
import BabyAvatar from "@client/components/BabyAvatar";
import {
  ageLabel,
  childDisplayName,
  fmtDateOnly,
  motherLabel,
} from "@client/lib/format";
import type { KaderChildrenQueryParams } from "@client/api";

interface Props {
  data: any | null;
  busy: boolean;
  onSearch: (q: KaderChildrenQueryParams) => void;
}

/** Wilayah Saya: balita di RT tugas kader (read-only — tidak ada aksi edit di sini). */
export default function KaderWilayahPage(props: Props) {
  const [q, setQ] = createSignal("");
  const [rt, setRt] = createSignal("ALL");
  const [status, setStatus] =
    createSignal<KaderChildrenQueryParams["status"]>("all");

  const run = (page: number) =>
    props.onSearch({ q: q() || undefined, rt: rt(), status: status(), page });

  // Pencarian live seperti halaman lain (issue #9): mengetik memfilter
  // setelah debounce singkat; Enter/tombol Tampilkan tetap memicu langsung.
  let searchTimer: ReturnType<typeof setTimeout> | undefined;
  const scheduleRun = () => {
    if (searchTimer) clearTimeout(searchTimer);
    searchTimer = setTimeout(() => run(1), 350);
  };
  onCleanup(() => {
    if (searchTimer) clearTimeout(searchTimer);
  });
  const children = () => props.data?.children ?? [];
  const pagination = () => props.data?.pagination;

  return (
    <div>
      <div class="panel" style={{ "margin-bottom": "14px" }}>
        <div class="small muted" style={{ "margin-bottom": "10px" }}>
          Hanya balita di RT wilayah tugasmu. Halaman ini hanya untuk dilihat —
          kunjungan tetap lewat daftar Hari Ini yang disetujui bidan.
        </div>
        <Show when={props.data?.totals}>
          {(t) => (
            <div class="trace-facts" style={{ "margin-bottom": "12px" }}>
              <span class="chip chip-grey">{t().all} balita di wilayahmu</span>
              <span class="chip chip-amber">
                {t().attention} perlu perhatian
              </span>
              <span class="chip chip-green">{t().ok} baik-baik saja</span>
            </div>
          )}
        </Show>
        <div class="postpone-row">
          <input
            type="search"
            placeholder="Cari nama ibu / anak…"
            value={q()}
            onInput={(e) => {
              setQ(e.currentTarget.value);
              scheduleRun();
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") run(1);
            }}
          />
          <select
            value={rt()}
            onChange={(e) => {
              setRt(e.currentTarget.value);
              run(1);
            }}
            aria-label="Filter RT"
          >
            <option value="ALL">Semua RT wilayah saya</option>
            <For each={(props.data?.rt_list ?? []) as string[]}>
              {(r) => <option value={r}>{r}</option>}
            </For>
          </select>
          <select
            value={status()}
            onChange={(e) => {
              setStatus(
                e.currentTarget.value as KaderChildrenQueryParams["status"],
              );
              run(1);
            }}
            aria-label="Filter status perhatian"
          >
            <option value="all">Semua</option>
            <option value="attention">Perlu perhatian</option>
            <option value="ok">Baik-baik saja</option>
          </select>
          <button
            type="button"
            class="btn btn-sm"
            disabled={props.busy}
            onClick={() => run(1)}
          >
            Tampilkan
          </button>
        </div>
      </div>

      <Show
        when={children().length > 0}
        fallback={
          <div class="panel empty-state">
            <div class="muted">Belum ada balita pada filter ini.</div>
            <Show
              when={q() || rt() !== "ALL" || status() !== "all"}
              fallback={
                <button
                  type="button"
                  class="btn btn-outline btn-sm"
                  disabled={props.busy}
                  onClick={() => run(1)}
                >
                  Muat ulang
                </button>
              }
            >
              <button
                type="button"
                class="btn btn-outline btn-sm"
                disabled={props.busy}
                onClick={() => {
                  setQ("");
                  setRt("ALL");
                  setStatus("all");
                  props.onSearch({ rt: "ALL", status: "all", page: 1 });
                }}
              >
                Hapus saringan
              </button>
            </Show>
          </div>
        }
      >
        <For each={children()}>
          {(c: any) => (
            <div class="panel" style={{ "margin-bottom": "10px" }}>
              <div
                style={{
                  display: "flex",
                  gap: "12px",
                  "align-items": "flex-start",
                }}
              >
                <BabyAvatar child={c} size={48} />
                <div style={{ flex: "1", "min-width": "0" }}>
                  <div
                    style={{
                      display: "flex",
                      "justify-content": "space-between",
                      gap: "8px",
                      "flex-wrap": "wrap",
                    }}
                  >
                    <strong>{childDisplayName(c)}</strong>
                    <span>
                      <Show when={c.active_task}>
                        <span class="chip chip-teal">
                          Ada tugas · {c.active_task.status}
                        </span>
                      </Show>
                      <Show when={c.active_referral}>
                        <span class="chip chip-rose">Sedang dirujuk</span>
                      </Show>
                      <Show when={!c.active_task && !c.active_referral}>
                        <span
                          class={`chip ${c.needs_attention ? "chip-amber" : "chip-green"}`}
                        >
                          {c.needs_attention
                            ? "Perlu perhatian"
                            : "Baik-baik saja"}
                        </span>
                      </Show>
                    </span>
                  </div>
                  <div class="small muted">
                    {motherLabel(c)} · {ageLabel(c.date_of_birth)} · {c.rt_rw}
                    {c.dasawisma ? ` · ${c.dasawisma}` : ""}
                  </div>
                  <Show when={c.latest_measurement}>
                    <div class="small" style={{ "margin-top": "4px" }}>
                      Terakhir ditimbang{" "}
                      {fmtDateOnly(c.latest_measurement.measured_date)}:{" "}
                      <span class="num">
                        {Number(c.latest_measurement.weight_kg).toFixed(2)} kg
                      </span>
                      {c.latest_measurement.assessment ? (
                        <> — {c.latest_measurement.assessment.label}</>
                      ) : null}
                    </div>
                  </Show>
                  <Show when={c.immunization_counts?.missed > 0}>
                    <div
                      class="small"
                      style={{
                        color: "var(--rose)",
                        "font-weight": 600,
                        "margin-top": "2px",
                      }}
                    >
                      {c.immunization_counts.missed} imunisasi terlewat menurut
                      catatan
                    </div>
                  </Show>
                  <Show when={c.attention_reasons?.length > 0}>
                    <ul
                      style={{
                        margin: "6px 0 0",
                        "padding-left": "18px",
                        color: "var(--ink-soft)",
                      }}
                    >
                      <For each={c.attention_reasons}>
                        {(r: string) => <li class="small">{r}</li>}
                      </For>
                    </ul>
                  </Show>
                </div>
              </div>
            </div>
          )}
        </For>
        <Show when={pagination() && pagination().totalPages > 1}>
          <div
            style={{
              display: "flex",
              gap: "8px",
              "align-items": "center",
              "margin-top": "8px",
            }}
          >
            <button
              type="button"
              class="btn btn-outline btn-sm"
              disabled={props.busy || pagination().page <= 1}
              onClick={() => run(pagination().page - 1)}
            >
              Sebelumnya
            </button>
            <span class="small muted">
              Halaman {pagination().page} dari {pagination().totalPages}
            </span>
            <button
              type="button"
              class="btn btn-outline btn-sm"
              disabled={
                props.busy || pagination().page >= pagination().totalPages
              }
              onClick={() => run(pagination().page + 1)}
            >
              Berikutnya
            </button>
          </div>
        </Show>
      </Show>
    </div>
  );
}
