import { createEffect, createSignal } from "solid-js";
import type { Accessor } from "solid-js";
import { kaderApi } from "../../api";
import { childDisplayName } from "../../lib/format";
import type { AbsenceReasonCode, OutcomeCode } from "../../../shared/types";
import {
  enqueueQueued,
  isNetworkError,
  type QueuedMutation,
} from "../../lib/kaderOfflineQueue";
import { playError, playSlide, playSuccess } from "../../lib/sfx";

/**
 * Draf hasil kunjungan kader dari popup (mulai kunjungan + catat hasil).
 * Meniru KaderView (runQueued + KaderOutcomeForm) supaya perilaku
 * persis sama, termasuk antrean offline.
 */
export function createKaderOutcome(
  getSelectedChildId: Accessor<string | null>,
) {
  // ── Aksi kader dari popup: mulai kunjungan + catat hasil ─────────
  // Meniru KaderView (runQueued + KaderOutcomeForm) supaya perilaku
  // persis sama, termasuk antrean offline. Bedanya: deteksi offline
  // juga melihat navigator.onLine (error treaty yang dibungkus unwrap
  // tidak terbaca sebagai network error — lihat UJI-03).
  const [amShowForm, setAmShowForm] = createSignal(false);
  const [amOutcome, setAmOutcome] = createSignal<OutcomeCode>(
    "VISITED_BRING_CHILD",
  );
  const [amNotes, setAmNotes] = createSignal("");
  const [amAbsence, setAmAbsence] = createSignal<AbsenceReasonCode | "">("");
  const [amPromised, setAmPromised] = createSignal("");
  const [amDanger, setAmDanger] = createSignal(false);
  const [amMutationId, setAmMutationId] = createSignal(crypto.randomUUID());
  const [amBusy, setAmBusy] = createSignal(false);
  const [amFeedback, setAmFeedback] = createSignal<{
    kind: "success" | "error";
    text: string;
  } | null>(null);
  const [amTaskStatus, setAmTaskStatus] = createSignal<string | null>(null);
  let lastAmChildId: string | null = null;

  function handleOutcomeChange(code: OutcomeCode) {
    setAmOutcome(code);
    setAmDanger(false);
  }

  function resetAmDraft() {
    setAmShowForm(false);
    setAmOutcome("VISITED_BRING_CHILD");
    setAmNotes("");
    setAmAbsence("");
    setAmPromised("");
    setAmDanger(false);
    setAmMutationId(crypto.randomUUID());
    setAmFeedback(null);
    setAmTaskStatus(null);
  }
  createEffect(() => {
    const id = getSelectedChildId();
    if (id !== lastAmChildId) {
      lastAmChildId = id;
      resetAmDraft();
    }
  });

  async function runAmQueued(
    fn: () => Promise<any>,
    okMsg: string,
    queued?: QueuedMutation,
    offlineMsg?: string,
  ): Promise<"ok" | "queued" | "error"> {
    setAmBusy(true);
    try {
      await fn();
      playSuccess();
      setAmFeedback({ kind: "success", text: okMsg });
      return "ok";
    } catch (e: any) {
      const offline = !navigator.onLine || isNetworkError(e);
      if (queued && offline) {
        enqueueQueued(queued);
        playSlide();
        setAmFeedback({
          kind: "success",
          text:
            offlineMsg ??
            "Tersimpan di perangkat — akan terkirim saat online lagi.",
        });
        return "queued";
      }
      playError();
      setAmFeedback({
        kind: "error",
        text: e?.message ?? "Aksi gagal. Coba lagi ya.",
      });
      return "error";
    } finally {
      setAmBusy(false);
    }
  }

  async function startAmVisit(taskId: string, childName: string) {
    const result = await runAmQueued(
      () => kaderApi.startTask(taskId),
      "Kunjungan dimulai. Selamat berkunjung!",
      {
        key: `start:${taskId}`,
        kind: "start",
        label: `Mulai kunjungan ${childName}`,
        payload: { taskId },
        queuedAt: new Date().toISOString(),
      },
      "Mulai kunjungan tersimpan offline — akan dimulai di server saat online.",
    );
    if (result !== "error") {
      setAmShowForm(true);
      if (result === "ok") setAmTaskStatus("IN_PROGRESS");
    }
  }

  async function saveAmOutcome(taskId: string, child: any, weightKg?: number) {
    if (amOutcome() === "DANGER_SIGN" && !amDanger()) {
      setAmDanger(true);
      return;
    }
    const payload = {
      taskId,
      outcome_code: amOutcome(),
      notes: amNotes().trim() || undefined,
      weight_kg: weightKg,
      absence_reason: amAbsence() || undefined,
      promised_date: amPromised() || undefined,
      client_mutation_id: amMutationId(),
    };
    const result = await runAmQueued(
      async () => {
        const r: any = await kaderApi.recordOutcome(taskId, payload);
        if (r?.status) setAmTaskStatus(r.status);
      },
      amOutcome() === "DANGER_SIGN"
        ? `Tanda bahaya pada ${childDisplayName(child)} dieskalasikan ke bidan.`
        : `Kunjungan ${childDisplayName(child)} tersimpan.`,
      {
        key: payload.client_mutation_id,
        kind: "outcome",
        label: `Hasil kunjungan ${childDisplayName(child)}`,
        payload,
        queuedAt: new Date().toISOString(),
      },
    );
    if (result === "error") return;
    setAmShowForm(false);
    setAmNotes("");
    setAmAbsence("");
    setAmPromised("");
    setAmDanger(false);
    setAmMutationId(crypto.randomUUID());
  }

  return {
    amShowForm,
    setAmShowForm,
    amOutcome,
    setAmOutcome,
    amNotes,
    setAmNotes,
    amAbsence,
    setAmAbsence,
    amPromised,
    setAmPromised,
    amDanger,
    setAmDanger,
    amBusy,
    amFeedback,
    amTaskStatus,
    handleOutcomeChange,
    startAmVisit,
    saveAmOutcome,
  };
}
