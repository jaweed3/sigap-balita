import { onCleanup, onMount, type Accessor, type Setter } from "solid-js";
import { kaderApi } from "../../api";
import type { Feedback } from "../../components/FeedbackPopup";
import { childDisplayName } from "../../lib/format";
import type { AbsenceReasonCode, OutcomeCode } from "../../../shared/types";
import { isActionableStatus } from "../kader/outcomes";
import type { KaderPage } from "./pageTitles";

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
  wilayah: Accessor<any>;
  historyLoaded: Accessor<boolean>;
  setPage: Setter<KaderPage>;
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

/** Aksi halaman kader atas tugas terpilih (mulai kunjungan, catat hasil, WA ibu, sinkron antrean). */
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
  }

  onMount(() => {
    // Antrean offline dari sesi sebelumnya ikut ter-flush setelah data awal
    // dimuat — reload sesudah jaringan hidup tidak lagi menyisakan antrean.
    void init().then(() => {
      if (queueCount() > 0) void flushQueue();
    });
    const onOnline = () => {
      flushQueue();
    };
    const onVisible = () => {
      if (document.visibilityState === "visible" && queueCount() > 0)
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

  async function startVisit() {
    const t = selected();
    if (!t) return;
    const result = await runQueued(
      async () => {
        await kaderApi.startTask(t.id);
      },
      "Kunjungan dimulai. Selamat berkunjung!",
      {
        key: `start:${t.id}`,
        kind: "start",
        label: `Mulai kunjungan ${childDisplayName(t)}`,
        payload: { taskId: t.id },
        queuedAt: new Date().toISOString(),
      },
      "Mulai kunjungan tersimpan offline — akan dimulai di server saat online.",
    );
    if (result !== "error") {
      setShowOutcomeForm(true);
      if (result === "ok") refreshKeepingSelection();
    }
  }

  async function saveOutcome() {
    const t = selected();
    if (!t) return;
    if (outcome() === "DANGER_SIGN" && !dangerConfirmed()) {
      setDangerConfirmed(true);
      return;
    }
    const payload = {
      taskId: t.id,
      outcome_code: outcome(),
      notes: notes().trim() || undefined,
      absence_reason: absenceReason() || undefined,
      promised_date: promisedDate() || undefined,
      client_mutation_id: mutationId(),
    };
    const result = await runQueued(
      async () => {
        await kaderApi.recordOutcome(t.id, payload);
      },
      outcome() === "DANGER_SIGN"
        ? `Tanda bahaya pada ${childDisplayName(t)} dieskalasikan ke bidan.`
        : `Kunjungan ${childDisplayName(t)} tersimpan.`,
      {
        key: payload.client_mutation_id,
        kind: "outcome",
        label: `Hasil kunjungan ${childDisplayName(t)}`,
        payload,
        queuedAt: new Date().toISOString(),
      },
    );
    if (result === "error") return;
    setShowOutcomeForm(false);
    setMobilePane("list");
    resetDraft();
    const list = result === "ok" ? await reloadToday() : tasks();
    const next = list.find(
      (x) => x.id !== t.id && isActionableStatus(x.status),
    );
    if (next) {
      setSelectedId(next.id);
      loadBrief(next.id);
    } else {
      setSelectedId(null);
    }
  }

  async function saveMotherPhone(phone: string) {
    const t = selected();
    if (!t) return;
    const result = await runQueued(
      async () => {
        await kaderApi.updateMotherPhone(t.child_id, phone);
      },
      `Nomor WA ibu ${childDisplayName(t)} tersimpan.`,
      {
        key: `phone:${t.child_id}:${phone}`,
        kind: "phone",
        label: `Nomor WA ibu ${childDisplayName(t)}`,
        payload: { childId: t.child_id, phone },
        queuedAt: new Date().toISOString(),
      },
    );
    if (result === "ok") refreshKeepingSelection();
  }

  async function sendParentMessage(kind: "reminder" | "followup") {
    const t = selected();
    if (!t) return;
    const sentInfo: {
      value: { delivered?: boolean; queued?: boolean } | null;
    } = { value: null };
    const ok = await run(
      async () => {
        sentInfo.value = await kaderApi.parentMessage(t.id, kind);
      },
      kind === "reminder"
        ? "Pengingat WA diproses."
        : "Tindak lanjut WA (template) diproses.",
    );
    if (ok) {
      if (sentInfo.value?.queued && !sentInfo.value?.delivered) {
        setFeedback({
          kind: "success",
          message:
            kind === "reminder"
              ? "Pengingat tercatat di outbox simulasi — belum terkirim via WhatsApp."
              : "Tindak lanjut tercatat di outbox simulasi — belum terkirim via WhatsApp.",
          key: Date.now(),
        });
      }
      loadBrief(t.id);
    }
  }

  async function syncNow() {
    const r = await flushQueue();
    if (r.sent > 0 && selectedId()) loadBrief(selectedId()!);
  }

  return {
    init,
    goPage,
    openTask,
    refreshKeepingSelection,
    startVisit,
    saveOutcome,
    saveMotherPhone,
    sendParentMessage,
    syncNow,
  };
}
