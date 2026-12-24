import { onCleanup, onMount, type Accessor, type Setter } from "solid-js";
import type { Feedback } from "@client/components/FeedbackPopup";
import type { TaskPatch } from "@client/lib/offline/snapshot";
import type { AbsenceReasonCode, OutcomeCode } from "@shared/types";
import { isActionableStatus } from "@client/features/kader/task-detail/outcomes";
import type { KaderPage } from "@client/features/kader/today/pageTitles";
import { useKaderVisitActions } from "@client/features/kader/today/useKaderVisitActions";
import { useKaderMessageActions } from "@client/features/kader/today/useKaderMessageActions";

export interface KaderActionsDeps {
  selected: Accessor<any>;
  tasks: Accessor<any[]>;
  selectedId: Accessor<string | null>;
  setSelectedId: Setter<string | null>;
  setShowOutcomeForm: Setter<boolean>;
  setMobilePane: Setter<"list" | "detail">;
  outcome: Accessor<OutcomeCode>;
  notes: Accessor<string>;
  absenceReason: Accessor<AbsenceReasonCode | "">;
  promisedDate: Accessor<string>;
  dangerConfirmed: Accessor<boolean>;
  setOutcome: Setter<OutcomeCode>;
  setNotes: Setter<string>;
  setAbsenceReason: Setter<AbsenceReasonCode | "">;
  setPromisedDate: Setter<string>;
  setDangerConfirmed: Setter<boolean>;
  mutationId: Accessor<string>;
  setMutationId: Setter<string>;
  queueCount: Accessor<number>;
  offline: Accessor<boolean>;
  applyLocalTaskPatch: (taskId: string, patch: TaskPatch) => void;
  wilayah: Accessor<any>;
  historyLoaded: Accessor<boolean>;
  setPage: (next: KaderPage) => void;
  setFeedback: Setter<Feedback | null>;
  reloadToday: () => Promise<any[]>;
  loadBrief: (id: string) => Promise<any>;
  loadWilayah: (q?: any) => Promise<any>;
  loadHistory: () => Promise<any>;
  flushQueue: () => Promise<{
    sent: number;
    dropped: number;
    remaining: number;
  }>;
  runQueued: (...args: any[]) => Promise<"ok" | "queued" | "error">;
  run: (...args: any[]) => Promise<boolean>;
}

/**
 * Aksi halaman kader atas tugas terpilih (mulai kunjungan, catat hasil,
 * WA ibu, sinkron antrean). Isi dipecah: useKaderVisitActions (start +
 * outcome), useKaderMessageActions (nomor WA + kirim pesan).
 */
export function useKaderActions(deps: KaderActionsDeps) {
  const {
    selected,
    tasks,
    selectedId,
    setSelectedId,
    setShowOutcomeForm,
    setMobilePane,
    outcome,
    notes,
    absenceReason,
    promisedDate,
    dangerConfirmed,
    setOutcome,
    setNotes,
    setAbsenceReason,
    setPromisedDate,
    setDangerConfirmed,
    mutationId,
    setMutationId,
    queueCount,
    offline,
    applyLocalTaskPatch,
    wilayah,
    historyLoaded,
    setPage,
    setFeedback,
    reloadToday,
    loadBrief,
    loadWilayah,
    loadHistory,
    flushQueue,
    runQueued,
    run,
  } = deps;

  function resetDraft() {
    setOutcome("VISITED_BRING_CHILD");
    setNotes("");
    setAbsenceReason("");
    setPromisedDate("");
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
    // Reload yang berhasil juga menjadi momen terbaik mengirim antrean lama —
    // termasuk saat kader menekan "Coba sambungkan" dari banner luring.
    if (!offline() && queueCount() > 0) void flushQueue();
  }

  onMount(() => {
    // Antrean offline dari sesi sebelumnya ikut ter-flush setelah data awal
    // dimuat lewat init() — reload sesudah jaringan hidup tidak menyisakan antrean.
    void init();
    const onOnline = () => {
      flushQueue();
    };
    const onVisible = () => {
      if (
        document.visibilityState === "visible" &&
        !offline() &&
        queueCount() > 0
      )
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

  const visit = useKaderVisitActions({
    selected,
    tasks,
    setSelectedId,
    setShowOutcomeForm,
    setMobilePane,
    outcome,
    notes,
    absenceReason,
    promisedDate,
    dangerConfirmed,
    setDangerConfirmed,
    mutationId,
    applyLocalTaskPatch,
    loadBrief,
    reloadToday,
    runQueued,
    refreshKeepingSelection,
    resetDraft,
  });
  const messages = useKaderMessageActions({
    selected,
    offline,
    setFeedback,
    loadBrief,
    refreshKeepingSelection,
    run,
    runQueued,
  });

  async function syncNow() {
    const before = queueCount();
    const r = await flushQueue();
    if (r.sent > 0 && selectedId()) loadBrief(selectedId()!);
    if (before > 0 && r.sent === 0 && r.dropped === 0 && r.remaining > 0) {
      setFeedback({
        kind: "error",
        message:
          "Belum bisa terhubung ke server. Data tetap tersimpan di perangkat — coba lagi saat sinyal kembali.",
        key: Date.now(),
      });
    }
  }

  return {
    init,
    goPage,
    openTask,
    refreshKeepingSelection,
    startVisit: visit.startVisit,
    saveOutcome: visit.saveOutcome,
    saveMotherPhone: messages.saveMotherPhone,
    sendParentMessage: messages.sendParentMessage,
    syncNow,
  };
}
