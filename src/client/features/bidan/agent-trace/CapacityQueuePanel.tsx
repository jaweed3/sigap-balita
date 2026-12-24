import { For, Show } from "solid-js";
import type { CapacityQueue, CapacityQueueItem } from "@shared/types";
import {
  childDisplayName,
  taskStatusLabel,
  taskStatusTone,
} from "@client/lib/format";
import { displayQueueNote, displayText } from "@client/lib/agentModeLabel";
import { evidenceChipLabels } from "@client/features/bidan/agent-trace/toolTraceView";
import mascotCalm from "@client/assets/mascot-calm.webp"; // tenang — daftar tunggu kosong

function QueueRow(props: {
  item: CapacityQueueItem;
  task: any | null;
  waitlist: boolean;
  busy: boolean;
  onApproveTask: (task: any) => void;
  onOpenDraft: (taskId: string) => void;
}) {
  const chips = () => evidenceChipLabels(props.item.codes);
  const canApprove = () =>
    !props.waitlist &&
    props.task?.status === "PENDING_MIDWIFE_APPROVAL" &&
    props.task?.reminder_draft_status !== "REJECTED";
  const hasDraft = () =>
    !props.waitlist &&
    !!props.task?.reminder_draft_status &&
    props.task.reminder_draft_status !== "REJECTED";

  return (
    <li class="agent-queue-row" classList={{ "is-waitlist": props.waitlist }}>
      <div class="agent-queue-row-main">
        <div class="agent-queue-head">
          <span class="agent-queue-pos num" aria-hidden="true">
            {props.item.queue_position}
          </span>
          <div style={{ "min-width": "0" }}>
            <strong>
              {props.task ? childDisplayName(props.task) : "Anak"}{" "}
              <span class="small muted">di {props.item.rt_rw || "RT"}</span>
            </strong>
            <div class="agent-evidence-chips">
              <For each={chips()}>
                {(chip) => <span class="chip chip-grey">{chip}</span>}
              </For>
              <Show when={chips().length === 0}>
                <span class="chip chip-grey">Perlu perhatian bidan</span>
              </Show>
            </div>
          </div>
        </div>
        <p class="agent-queue-reason small">{displayText(props.item.reason)}</p>
        <Show when={props.item.kader_label}>
          {(label) => (
            <p class="small muted" style={{ margin: "4px 0 0" }}>
              Kader wilayah: {label()}
            </p>
          )}
        </Show>
      </div>

      <div class="agent-queue-actions">
        <Show when={props.waitlist}>
          <span class="chip chip-amber">Tanpa tugas aktif</span>
        </Show>
        <Show when={!props.waitlist && props.task}>
          {(t) => (
            <Show when={t().status !== "PENDING_MIDWIFE_APPROVAL"}>
              <span class={`chip chip-${taskStatusTone(t().status)}`}>
                {taskStatusLabel(t().status)}
              </span>
            </Show>
          )}
        </Show>
        <Show when={canApprove()}>
          <button
            type="button"
            class="btn btn-sm"
            disabled={props.busy}
            onClick={() => props.onApproveTask(props.task)}
          >
            Setujui kunjungan
          </button>
        </Show>
        <Show when={hasDraft()}>
          <button
            type="button"
            class="btn btn-outline btn-sm"
            onClick={() => props.onOpenDraft(props.task.id)}
          >
            Tinjau draf pengingat
          </button>
        </Show>
      </div>
    </li>
  );
}

/** Antrean aktif dan daftar tunggu tampil terpisah. Persetujuan hanya
 *  untuk antrean aktif; waitlist WAITLISTED_NO_TASK tidak punya tombol
 *  setujui atau dispatch. */
export default function CapacityQueuePanel(props: {
  queue: CapacityQueue | null;
  tasks: any[];
  busy: boolean;
  onApproveTask: (task: any) => void;
  onOpenDraft: (taskId: string) => void;
}) {
  const summary = () => props.queue?.summary ?? null;
  const taskFor = (alias: string) =>
    props.tasks.find((t) => t.child_alias === alias) ?? null;

  return (
    <section class="panel agent-queue" aria-labelledby="agent-queue-title">
      <div class="agent-demo-head">
        <div>
          <h2 id="agent-queue-title" style={{ "margin-bottom": "4px" }}>
            Antrean kunjungan sadar kapasitas
          </h2>
          <p class="small muted" style={{ margin: 0 }}>
            Anak risiko tertinggi diproses lebih dulu. Daftar tunggu tidak
            mendapat tugas aktif sebelum kapasitas dibuka atau bidan menyetujui.
          </p>
        </div>
      </div>

      <Show
        when={summary()}
        fallback={
          <p class="small muted" style={{ margin: 0 }}>
            Belum ada antrean sadar kapasitas. Jalankan pindaian agen dulu.
          </p>
        }
      >
        {(s) => (
          <>
            <div class="agent-capacity-strip">
              <div>
                <span class="small muted">Kapasitas berlaku</span>
                <strong class="num">
                  {s().capacity_per_kader} kunjungan per kader
                </strong>
              </div>
              <div>
                <span class="small muted">Total slot</span>
                <strong class="num">{s().total_capacity}</strong>
              </div>
              <div>
                <span class="small muted">Antrean aktif</span>
                <strong class="num">{s().active_count} anak</strong>
              </div>
              <div>
                <span class="small muted">Daftar tunggu</span>
                <strong class="num">{s().waitlist_count} anak</strong>
              </div>
              <div>
                <span class="small muted">Wilayah</span>
                <strong class="num">
                  {s().rt_count} RT · {s().kader_count} kader
                </strong>
              </div>
            </div>

            <Show when={s().assumption}>
              {(a) => (
                <p class="agent-queue-assumption small">
                  <strong>Asumsi kapasitas:</strong> {displayText(a())}
                </p>
              )}
            </Show>
            <ul class="agent-queue-notes small">
              <For each={s().notes}>
                {(note) => <li>{displayQueueNote(note)}</li>}
              </For>
            </ul>

            <Show when={(props.queue?.groups_per_rt ?? []).length > 0}>
              <section
                class="agent-rt-groups"
                aria-label="Pengelompokan per RT"
              >
                <For each={props.queue?.groups_per_rt ?? []}>
                  {(g) => (
                    <div class="agent-rt-card">
                      <strong>RT {g.rt_rw}</strong>
                      <span class="small muted">
                        {g.kader_label ?? "Kader belum ditetapkan"} · aktif{" "}
                        {g.active_count} dari kapasitas {g.capacity}, tunggu{" "}
                        {g.waitlist_count}
                      </span>
                    </div>
                  )}
                </For>
              </section>
            </Show>

            <div class="agent-queue-columns">
              <div class="agent-queue-col">
                <h3>
                  Antrean aktif{" "}
                  <span class="chip chip-teal num">
                    {props.queue?.active_queue.length ?? 0}
                  </span>
                </h3>
                <p class="small muted" style={{ margin: "0 0 10px" }}>
                  Hasil pindai terakhir yang masuk kapasitas kader; keputusan
                  bidan tercatat per tugas.
                </p>
                <Show
                  when={(props.queue?.active_queue.length ?? 0) > 0}
                  fallback={
                    <p class="small muted">Tidak ada anak di antrean aktif.</p>
                  }
                >
                  <ol class="agent-queue-list">
                    <For each={props.queue?.active_queue ?? []}>
                      {(item) => (
                        <QueueRow
                          item={item}
                          task={taskFor(item.child_alias)}
                          waitlist={false}
                          busy={props.busy}
                          onApproveTask={props.onApproveTask}
                          onOpenDraft={props.onOpenDraft}
                        />
                      )}
                    </For>
                  </ol>
                </Show>
              </div>

              <div class="agent-queue-col">
                <h3>
                  Daftar tunggu{" "}
                  <span class="chip chip-amber num">
                    {props.queue?.waitlist.length ?? 0}
                  </span>
                </h3>
                <p class="small muted" style={{ margin: "0 0 10px" }}>
                  Terurut risiko dari pindaian terakhir, tanpa tugas aktif dan
                  tanpa tombol setujui.
                </p>
                <Show
                  when={(props.queue?.waitlist.length ?? 0) > 0}
                  fallback={
                    <div class="agent-empty-mascot">
                      <img src={mascotCalm} alt="" aria-hidden="true" />
                      <p class="small muted" style={{ margin: 0 }}>
                        Tidak ada anak di daftar tunggu dari pindaian terakhir.
                      </p>
                    </div>
                  }
                >
                  <ol class="agent-queue-list">
                    <For each={props.queue?.waitlist ?? []}>
                      {(item) => (
                        <QueueRow
                          item={item}
                          task={taskFor(item.child_alias)}
                          waitlist={true}
                          busy={props.busy}
                          onApproveTask={props.onApproveTask}
                          onOpenDraft={props.onOpenDraft}
                        />
                      )}
                    </For>
                  </ol>
                </Show>
              </div>
            </div>
          </>
        )}
      </Show>
    </section>
  );
}
