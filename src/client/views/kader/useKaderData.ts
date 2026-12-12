import { createEffect, createSignal } from "solid-js";
import { kaderApi, type KaderChildrenQueryParams } from "../../api";
import type { Feedback } from "../../components/FeedbackPopup";
import {
  enqueueQueued,
  isNetworkError,
  loadQueue,
  removeQueued,
  saveQueue,
  type QueuedMutation,
} from "../../lib/kaderOfflineQueue";

/**
 * Data kader: ringkasan Hari Ini + daftar tugas + brief terpilih dipakai
 * bersama semua halaman kader. Mutasi lewat `runQueued` — gagal jaringan
 * masuk antrian offline (localStorage) dan bisa disinkronkan belakangan;
 * penolakan server (400/403/409) ditampilkan apa adanya, tidak diantrekan.
 */
export function useKaderData() {
  const [summary, setSummary] = createSignal<any>(null);
  const [tasks, setTasks] = createSignal<any[]>([]);
  const [brief, setBrief] = createSignal<any>(null);
  const [briefLoading, setBriefLoading] = createSignal(false);
  const [wilayah, setWilayah] = createSignal<any>(null);
  const [historyTasks, setHistoryTasks] = createSignal<any[]>([]);
  const [historyLoaded, setHistoryLoaded] = createSignal(false);
  const [err, setErr] = createSignal("");
  const [feedback, setFeedback] = createSignal<Feedback | null>(null);
  const [busy, setBusy] = createSignal(false);
  const [loading, setLoading] = createSignal(true);
  const [queueCount, setQueueCount] = createSignal(loadQueue().length);

  function refreshQueueCount() {
    setQueueCount(loadQueue().length);
  }

  async function reloadToday(): Promise<any[]> {
    setErr("");
    try {
      const [s, t] = await Promise.all([
        kaderApi.summary(),
        kaderApi.tasksMine({ scope: "latest" }),
      ]);
      setSummary(s);
      const list = t.tasks ?? [];
      setTasks(list);
      return list;
    } catch (e: any) {
      setErr(e?.message ?? "Gagal memuat tugas.");
      return [];
    } finally {
      setLoading(false);
    }
  }

  let briefSeq = 0;
  async function loadBrief(taskId: string) {
    const seq = ++briefSeq;
    setBriefLoading(true);
    try {
      const b = await kaderApi.brief(taskId);
      if (seq !== briefSeq) return b; // respons tugas lama datang belakangan — jangan timpa yang terbaru
      setBrief(b);
      return b;
    } catch {
      if (seq === briefSeq) setBrief(null);
      return null;
    } finally {
      if (seq === briefSeq) setBriefLoading(false);
    }
  }

  async function loadWilayah(q: KaderChildrenQueryParams = {}) {
    try {
      const data = await kaderApi.children(q);
      setWilayah(data);
      return data;
    } catch (e: any) {
      setFeedback({
        kind: "error",
        message: e?.message ?? "Gagal memuat wilayah.",
        key: Date.now(),
      });
      return null;
    }
  }

  async function loadHistory() {
    try {
      const data = await kaderApi.tasksMine({ scope: "history" });
      setHistoryTasks(data.tasks ?? []);
      setHistoryLoaded(true);
      return data.tasks ?? [];
    } catch (e: any) {
      setFeedback({
        kind: "error",
        message: e?.message ?? "Gagal memuat riwayat.",
        key: Date.now(),
      });
      return [];
    }
  }

  async function executeQueued(item: QueuedMutation): Promise<void> {
    const p = item.payload;
    if (item.kind === "outcome") {
      await kaderApi.recordOutcome(p.taskId, {
        outcome_code: p.outcome_code,
        notes: p.notes || undefined,
        absence_reason: p.absence_reason || undefined,
        promised_date: p.promised_date || undefined,
        client_mutation_id: p.client_mutation_id,
      });
    } else if (item.kind === "start") {
      await kaderApi.startTask(p.taskId);
    } else if (item.kind === "phone") {
      await kaderApi.updateMotherPhone(p.childId, p.phone);
    }
  }

  /** Kirim semua antrian berurutan. Gagal jaringan = berhenti (sisanya tetap antre); penolakan server = item dibuang & dilaporkan. */
  async function flushQueue(): Promise<{
    sent: number;
    dropped: number;
    remaining: number;
  }> {
    const items = loadQueue();
    if (items.length === 0) return { sent: 0, dropped: 0, remaining: 0 };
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
        } catch (e: any) {
          if (isNetworkError(e)) break;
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
    return { sent, dropped, remaining: loadQueue().length };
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
        enqueueQueued(queued);
        refreshQueueCount();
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

  // Sinyal tick dipertahankan untuk pola retry yang sama seperti useBidanData.
  const [tick, setTick] = createSignal(0);
  createEffect(() => {
    if (tick() > 0) reloadToday();
  });

  return {
    summary,
    tasks,
    brief,
    briefLoading,
    wilayah,
    historyTasks,
    historyLoaded,
    err,
    setErr,
    feedback,
    setFeedback,
    busy,
    setBusy,
    loading,
    setLoading,
    queueCount,
    refreshQueueCount,
    reloadToday,
    loadBrief,
    loadWilayah,
    loadHistory,
    flushQueue,
    runQueued,
    run,
    tick,
    setTick,
  };
}
