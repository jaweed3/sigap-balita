import { createSignal, type Setter } from "solid-js";
import type { PublicUser } from "@shared/types";
import { kaderApi } from "@client/api";
import type { KaderTaskList } from "@client/lib/api/summaryTypes";
import type { Feedback } from "@client/components/FeedbackPopup";
import {
  countQueueFor,
  enqueueQueued,
  isNetworkError,
  loadQueue,
  loadQueueFor,
  removeQueued,
  saveQueue,
  type QueuedMutation,
} from "@client/lib/kaderOfflineQueue";

export interface KaderQueueDeps {
  user: PublicUser;
  setOnline: Setter<boolean>;
  setFeedback: Setter<Feedback | null>;
  reloadToday: () => Promise<KaderTaskList>;
}

/** Antrean offline kader: eksekusi ulang mutasi tersimpan + flush berurutan. */
export function useKaderQueue(deps: KaderQueueDeps) {
  const { user, setOnline, setFeedback, reloadToday } = deps;
  const [busy, setBusy] = createSignal(false);
  const [queueCount, setQueueCount] = createSignal(countQueueFor(user.id));

  function refreshQueueCount() {
    setQueueCount(countQueueFor(user.id));
  }

  async function executeQueued(item: QueuedMutation): Promise<void> {
    const p = item.payload;
    if (item.kind === "outcome") {
      await kaderApi.recordOutcome(p.taskId, {
        outcome_code: p.outcome_code,
        notes: p.notes || undefined,
        absence_reason: p.absence_reason || undefined,
        promised_date: p.promised_date || undefined,
        weight_kg: typeof p.weight_kg === "number" ? p.weight_kg : undefined,
        client_mutation_id: p.client_mutation_id,
      });
    } else if (item.kind === "start") {
      await kaderApi.startTask(p.taskId);
    } else if (item.kind === "phone") {
      await kaderApi.updateMotherPhone(p.childId, p.phone);
    }
  }

  /** Kirim semua antrian milik kader ini berurutan. Gagal jaringan = berhenti; penolakan server = item dibuang & dilaporkan. */
  let flushing = false;
  async function flushQueue(): Promise<{
    sent: number;
    dropped: number;
    remaining: number;
  }> {
    if (flushing) {
      return { sent: 0, dropped: 0, remaining: countQueueFor(user.id) };
    }
    const items = loadQueueFor(user.id);
    if (items.length === 0) return { sent: 0, dropped: 0, remaining: 0 };
    flushing = true;
    setBusy(true);
    let sent = 0;
    let dropped = 0;
    let firstError: string | null = null;
    try {
      for (const item of items) {
        try {
          await executeQueued(item);
          removeQueued(item.key);
          sent += 1;
          setOnline(true);
        } catch (e: any) {
          if (isNetworkError(e)) {
            setOnline(false);
            break;
          }
          removeQueued(item.key);
          dropped += 1;
          firstError =
            firstError ?? e?.message ?? "Sebagian data antrean ditolak server.";
        }
      }
    } finally {
      saveQueue(loadQueue());
      refreshQueueCount();
      setBusy(false);
      flushing = false;
    }
    if (sent > 0) {
      await reloadToday();
      setFeedback({
        kind: "success",
        message: `${sent} data offline terkirim ke server.`,
        key: Date.now(),
      });
    } else if (dropped > 0) {
      setFeedback({
        kind: "error",
        message: firstError ?? "Data offline ditolak server.",
        key: Date.now(),
      });
    }
    return { sent, dropped, remaining: countQueueFor(user.id) };
  }

  /**
   * Jalankan satu mutasi. Bila `queued` diberikan dan gagal jaringan,
   * mutasi masuk antrean offline. Mengembalikan "ok" | "queued" | "error".
   */
  async function runQueued(
    fn: () => Promise<unknown>,
    okMsg: string,
    queued?: QueuedMutation,
    offlineMsg = "Tersimpan di perangkat — akan terkirim saat online lagi.",
  ): Promise<"ok" | "queued" | "error"> {
    setBusy(true);
    try {
      await fn();
      setFeedback({ kind: "success", message: okMsg, key: Date.now() });
      return "ok";
    } catch (e: any) {
      if (queued && isNetworkError(e)) {
        enqueueQueued({ ...queued, user_id: user.id });
        refreshQueueCount();
        setOnline(false);
        setFeedback({ kind: "success", message: offlineMsg, key: Date.now() });
        return "queued";
      }
      setFeedback({
        kind: "error",
        message: e?.message ?? "Aksi gagal.",
        key: Date.now(),
      });
      return "error";
    } finally {
      setBusy(false);
    }
  }

  /** Mutasi online saja (mis. kirim WA) — tanpa antrean offline. */
  async function run(
    fn: () => Promise<unknown>,
    okMsg: string,
  ): Promise<boolean> {
    return (await runQueued(fn, okMsg)) === "ok";
  }

  return { busy, queueCount, refreshQueueCount, flushQueue, runQueued, run };
}
