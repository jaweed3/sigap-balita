import { createEffect, createSignal, For, Match, Show, Switch } from "solid-js";
import type { ReminderDraftView } from "@shared/types";
import { bidanApi } from "@client/api";
import { childDisplayName } from "@client/lib/format";
import { describedBy } from "@client/lib/formValidation";
import { playError, playSuccess } from "@client/lib/sfx";
import {
  canReviewDraft,
  draftCandidateTasks,
  draftViewFromTask,
} from "@client/features/bidan/agent-trace/reminderDraftView";

type DraftMode = "view" | "edit" | "reject";

const REJECTION_EFFECT_NOTE =
  "Menolak draf ini ikut menunda tugas kunjungan; tidak ada pesan yang masuk outbox.";

function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : "Permintaan gagal. Coba lagi.";
}

/**
 * Tinjau draf pengingat per tugas (UNIDA-530): lihat, ubah teks dan
 * prioritas, tolak dengan alasan, atau setujui memakai endpoint server.
 * Status sesudah aksi dan label outbox simulasi tampil jujur; pesan error
 * server ditampilkan apa adanya.
 */
export default function ReminderDraftPanel(props: {
  tasks: any[];
  onDataChanged: () => void;
  id?: string;
  focusTaskId?: string | null;
}) {
  const candidates = () => draftCandidateTasks(props.tasks);
  const [selectedId, setSelectedId] = createSignal<string | null>(null);
  const [views, setViews] = createSignal<Record<string, ReminderDraftView>>({});
  const [mode, setMode] = createSignal<DraftMode>("view");
  const [editText, setEditText] = createSignal("");
  const [editPriority, setEditPriority] = createSignal("0");
  const [rejectReason, setRejectReason] = createSignal("");
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal("");
  const [loadError, setLoadError] = createSignal("");
  let editField: HTMLTextAreaElement | undefined;
  let rejectField: HTMLTextAreaElement | undefined;

  const selectedTask = () =>
    candidates().find((t) => t.id === selectedId()) ?? null;
  const selectedView = (): ReminderDraftView | null => {
    const task = selectedTask();
    if (!task) return null;
    const derived = draftViewFromTask(task);
    if (
      derived &&
      (derived.status === "Disetujui bidan" ||
        derived.status === "Ditolak bidan")
    )
      return derived;
    return views()[task.id] ?? derived;
  };
  const statusTone = () => {
    const status = selectedView()?.status;
    if (status === "Disetujui bidan") return "chip-green";
    if (status === "Ditolak bidan") return "chip-red";
    if (status === "Sudah diedit bidan") return "chip-violet";
    return "chip-amber";
  };

  async function selectDraft(taskId: string) {
    setSelectedId(taskId);
    setMode("view");
    setError("");
    setLoadError("");
    const task = props.tasks.find((t) => t.id === taskId);
    const derived = draftViewFromTask(task);
    if (
      derived &&
      (derived.status === "Disetujui bidan" ||
        derived.status === "Ditolak bidan")
    )
      return;
    setBusy(true);
    try {
      const res = await bidanApi.reminderDraft(taskId);
      setViews((prev) => ({ ...prev, [taskId]: res.draf }));
    } catch (e: unknown) {
      setLoadError(errorMessage(e));
      playError();
    } finally {
      setBusy(false);
    }
  }

  createEffect(() => {
    const list = candidates();
    const focus = props.focusTaskId;
    if (focus && list.some((t) => t.id === focus) && selectedId() !== focus) {
      void selectDraft(focus);
    } else if (!selectedId() && list.length > 0) {
      void selectDraft(list[0].id);
    }
  });

  createEffect(() => {
    const current = mode();
    if (current === "edit") queueMicrotask(() => editField?.focus());
    else if (current === "reject") queueMicrotask(() => rejectField?.focus());
  });

  function startEdit() {
    const view = selectedView();
    if (!view) return;
    setEditText(view.draf);
    setEditPriority(String(view.prioritas));
    setError("");
    setMode("edit");
  }

  function startReject() {
    setRejectReason("");
    setError("");
    setMode("reject");
  }

  async function saveEdit() {
    const task = selectedTask();
    if (!task) return;
    if (!editText().trim()) {
      setError("Teks draf pengingat wajib diisi.");
      return;
    }
    const priority = Number(editPriority());
    if (!Number.isInteger(priority) || priority < 0 || priority > 100) {
      setError("Prioritas harus berupa angka bulat dari 0 sampai 100.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await bidanApi.editReminderDraft(task.id, {
        text: editText().trim(),
        priority_score: priority,
      });
      setViews((prev) => ({ ...prev, [task.id]: res.draf }));
      setMode("view");
      playSuccess();
      props.onDataChanged();
    } catch (e: unknown) {
      setError(errorMessage(e));
      playError();
    } finally {
      setBusy(false);
    }
  }

  async function rejectDraft() {
    const task = selectedTask();
    if (!task) return;
    if (!rejectReason().trim()) {
      setError("Isi alasan penolakan dulu.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await bidanApi.rejectReminderDraft(
        task.id,
        rejectReason().trim(),
      );
      setViews((prev) => ({ ...prev, [task.id]: res.draf }));
      setMode("view");
      props.onDataChanged();
    } catch (e: unknown) {
      setError(errorMessage(e));
      playError();
    } finally {
      setBusy(false);
    }
  }

  async function approveDraft() {
    const task = selectedTask();
    if (!task) return;
    setBusy(true);
    setError("");
    try {
      const res = await bidanApi.approveReminderDraft(task.id);
      setViews((prev) => ({ ...prev, [task.id]: res.draf }));
      setMode("view");
      playSuccess();
      props.onDataChanged();
    } catch (e: unknown) {
      setError(errorMessage(e));
      playError();
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      class="panel agent-drafts"
      id={props.id}
      aria-labelledby="agent-drafts-title"
    >
      <div class="agent-demo-head">
        <div>
          <h2 id="agent-drafts-title" style={{ "margin-bottom": "4px" }}>
            Draf pengingat untuk bidan
          </h2>
          <p class="small muted" style={{ margin: 0 }}>
            Bidan memeriksa isi dan prioritas sebelum pesan masuk outbox.
            WhatsApp masih berupa outbox simulasi, belum terkirim nyata.
          </p>
        </div>
      </div>

      <Show
        when={candidates().length > 0}
        fallback={
          <p class="small muted" style={{ margin: 0 }}>
            Belum ada draf pengingat. Jalankan pindaian agen dulu.
          </p>
        }
      >
        <div class="agent-drafts-layout">
          <section class="agent-drafts-list" aria-label="Pilih draf pengingat">
            <For each={candidates()}>
              {(task) => {
                const view = () =>
                  draftViewFromTask(task)?.status === "Disetujui bidan" ||
                  draftViewFromTask(task)?.status === "Ditolak bidan"
                    ? draftViewFromTask(task)
                    : (views()[task.id] ?? draftViewFromTask(task));
                return (
                  <button
                    type="button"
                    class="agent-draft-pick"
                    classList={{ "is-selected": selectedId() === task.id }}
                    aria-pressed={selectedId() === task.id}
                    onClick={() => void selectDraft(task.id)}
                  >
                    <span>
                      <strong>{childDisplayName(task)}</strong>
                      <span class="small muted" style={{ display: "block" }}>
                        Prioritas {task.priority_score ?? 0} · {task.rt_rw}
                      </span>
                    </span>
                    <span class="small">{view()?.status ?? "Menunggu"}</span>
                  </button>
                );
              }}
            </For>
          </section>

          <div class="agent-draft-detail">
            <Show when={selectedView()}>
              {(view) => (
                <>
                  <div class="agent-draft-head">
                    <div>
                      <strong>{childDisplayName(selectedTask())}</strong>
                      <p class="small muted" style={{ margin: "2px 0 0" }}>
                        {view().sumber} · {view().alasan_tindak_lanjut} ·
                        prioritas <span class="num">{view().prioritas}</span>
                      </p>
                    </div>
                    <span class={`chip ${statusTone()}`}>{view().status}</span>
                  </div>

                  <Show when={loadError()}>
                    {(message) => (
                      <p class="agent-inline-error small" role="alert">
                        {message()}
                      </p>
                    )}
                  </Show>

                  <Switch>
                    <Match when={mode() === "edit"}>
                      <div class="field">
                        <label for="agent-draft-text">Isi draf pengingat</label>
                        <textarea
                          ref={editField}
                          id="agent-draft-text"
                          rows={4}
                          maxlength={1000}
                          value={editText()}
                          aria-invalid={error() ? "true" : undefined}
                          aria-describedby={describedBy(
                            "agent-draft-text",
                            error() || undefined,
                          )}
                          onInput={(e) => setEditText(e.currentTarget.value)}
                        />
                      </div>
                      <div class="field">
                        <label for="agent-draft-priority">
                          Prioritas (0 sampai 100)
                        </label>
                        <input
                          id="agent-draft-priority"
                          type="number"
                          min={0}
                          max={100}
                          step={1}
                          value={editPriority()}
                          onInput={(e) =>
                            setEditPriority(e.currentTarget.value)
                          }
                        />
                      </div>
                      <div class="agent-draft-actions">
                        <button
                          type="button"
                          class="btn btn-sm"
                          disabled={busy()}
                          onClick={() => void saveEdit()}
                        >
                          Simpan perubahan
                        </button>
                        <button
                          type="button"
                          class="btn btn-outline btn-sm"
                          disabled={busy()}
                          onClick={() => setMode("view")}
                        >
                          Batal
                        </button>
                      </div>
                    </Match>
                    <Match when={mode() === "reject"}>
                      <div class="field">
                        <label for="agent-reject-reason">
                          Alasan penolakan
                        </label>
                        <textarea
                          ref={rejectField}
                          id="agent-reject-reason"
                          rows={3}
                          maxlength={1000}
                          value={rejectReason()}
                          aria-invalid={error() ? "true" : undefined}
                          aria-describedby={describedBy(
                            "agent-reject-reason",
                            error() || undefined,
                          )}
                          onInput={(e) =>
                            setRejectReason(e.currentTarget.value)
                          }
                        />
                      </div>
                      <p class="small muted" style={{ margin: 0 }}>
                        {REJECTION_EFFECT_NOTE}
                      </p>
                      <div class="agent-draft-actions">
                        <button
                          type="button"
                          class="btn btn-rose btn-sm"
                          disabled={busy()}
                          onClick={() => void rejectDraft()}
                        >
                          Simpan penolakan
                        </button>
                        <button
                          type="button"
                          class="btn btn-outline btn-sm"
                          disabled={busy()}
                          onClick={() => setMode("view")}
                        >
                          Batal
                        </button>
                      </div>
                    </Match>
                    <Match when={true}>
                      <blockquote class="agent-draft-body">
                        {view().draf}
                      </blockquote>
                      <Show when={view().alasan_penolakan}>
                        {(reason) => (
                          <p class="small" role="status">
                            <strong>Alasan penolakan:</strong> {reason()}
                          </p>
                        )}
                      </Show>
                      <Show when={view().status === "Ditolak bidan"}>
                        <p class="small muted" style={{ margin: 0 }}>
                          {REJECTION_EFFECT_NOTE}
                        </p>
                      </Show>
                      <p class="agent-draft-pengiriman small" role="status">
                        <strong>Pengiriman:</strong> {view().pengiriman}
                      </p>
                      <Show when={view().diedit_oleh}>
                        {(editor) => (
                          <p class="small muted" style={{ margin: 0 }}>
                            Diedit oleh {editor()}
                          </p>
                        )}
                      </Show>
                      <div class="agent-draft-actions">
                        <Show when={canReviewDraft(view())}>
                          <button
                            type="button"
                            class="btn btn-outline btn-sm"
                            disabled={busy()}
                            onClick={startEdit}
                          >
                            Ubah teks dan prioritas
                          </button>
                          <button
                            type="button"
                            class="btn btn-outline btn-sm"
                            disabled={busy()}
                            onClick={startReject}
                          >
                            Tolak draf
                          </button>
                          <button
                            type="button"
                            class="btn btn-sm"
                            disabled={busy()}
                            onClick={() => void approveDraft()}
                          >
                            Setujui draf
                          </button>
                        </Show>
                      </div>
                    </Match>
                  </Switch>

                  <Show when={error()}>
                    {(message) => (
                      <p class="agent-inline-error small" role="alert">
                        {message()}
                      </p>
                    )}
                  </Show>
                </>
              )}
            </Show>
          </div>
        </div>
      </Show>
    </section>
  );
}
