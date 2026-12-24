import { createMemo, createSignal, For, Show } from "solid-js";
import {
  ageLabel,
  childDisplayName,
  fmtDateOnly,
  motherLabel,
  outcomeLabel,
  periodLabelHuman,
  taskStatusLabel,
  taskStatusTone,
} from "@client/lib/format";

/** Riwayat: tugas & hasil semua siklus milik kader, dikelompokkan per periode (read-only). */
export default function KaderHistoryPage(props: {
  tasks: any[];
  loaded: boolean;
}) {
  const periods = createMemo(() => [
    ...new Set(
      props.tasks.map((t) => t.period_label as string).filter(Boolean),
    ),
  ]);
  const [period, setPeriod] = createSignal<string>("ALL");
  const visible = createMemo(() => {
    const p = period();
    const list =
      p === "ALL"
        ? props.tasks
        : props.tasks.filter((t) => t.period_label === p);
    return [...list].sort((a, b) =>
      String(
        b.outcome_at ?? b.completed_at ?? b.created_at ?? "",
      ).localeCompare(
        String(a.outcome_at ?? a.completed_at ?? a.created_at ?? ""),
      ),
    );
  });

  return (
    <div>
      <div class="panel" style={{ "margin-bottom": "14px" }}>
        <div class="small muted" style={{ "margin-bottom": "10px" }}>
          Semua tugas yang pernah dikirim bidan kepadamu, termasuk siklus yang
          sudah ditutup.
        </div>
        <div class="postpone-row">
          <select
            value={period()}
            onChange={(e) => setPeriod(e.currentTarget.value)}
            aria-label="Filter periode"
          >
            <option value="ALL">Semua periode</option>
            <For each={periods()}>{(p) => <option value={p}>{p}</option>}</For>
          </select>
          <span class="small muted">{visible().length} tugas</span>
        </div>
      </div>

      <Show
        when={visible().length > 0}
        fallback={
          <div class="panel empty-state">
            <div class="muted">
              {props.loaded
                ? "Belum ada riwayat pada periode ini."
                : "Memuat riwayat…"}
            </div>
            <Show when={props.loaded && period() !== "ALL"}>
              <button
                type="button"
                class="btn btn-outline btn-sm"
                onClick={() => setPeriod("ALL")}
              >
                Lihat semua periode
              </button>
            </Show>
          </div>
        }
      >
        <For each={visible()}>
          {(t: any) => (
            <div class="panel" style={{ "margin-bottom": "10px" }}>
              <div
                style={{
                  display: "flex",
                  "justify-content": "space-between",
                  gap: "8px",
                  "flex-wrap": "wrap",
                }}
              >
                <strong>{childDisplayName(t)}</strong>
                <span class={`chip chip-${taskStatusTone(t.status)}`}>
                  {taskStatusLabel(t.status)}
                </span>
              </div>
              <div class="small muted">
                {motherLabel(t)} · {ageLabel(t.date_of_birth)} · {t.rt_rw} ·
                periode{" "}
                {t.period_label ? periodLabelHuman(t.period_label) : "—"}
              </div>
              <Show when={t.outcome_code}>
                <div
                  class="small"
                  style={{
                    "margin-top": "5px",
                    color: "var(--emerald-deep)",
                    "font-weight": 600,
                  }}
                >
                  {outcomeLabel(t.outcome_code)}
                  {t.outcome_at ? <> · {fmtDateOnly(t.outcome_at)}</> : null}
                  {Number(t.outcome_count ?? 0) > 1 ? (
                    <>
                      {" "}
                      · {t.outcome_count} kali kunjungan pada tugas ini
                      (terakhir ditampilkan)
                    </>
                  ) : null}
                </div>
                <Show when={t.outcome_notes_saved}>
                  <div class="small muted">{t.outcome_notes_saved}</div>
                </Show>
              </Show>
            </div>
          )}
        </For>
      </Show>
    </div>
  );
}
