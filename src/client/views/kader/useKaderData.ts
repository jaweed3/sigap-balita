import {
  createEffect,
  createMemo,
  createSignal,
  onCleanup,
  onMount,
  untrack,
} from "solid-js";
import type { PublicUser } from "../../../shared/types";
import { kaderApi, type KaderChildrenQueryParams } from "../../api";
import type { KaderTaskList } from "../../lib/api/summaryTypes";
import type { Feedback } from "../../components/FeedbackPopup";
import {
  countQueueFor,
  enqueueQueued,
  isNetworkError,
  loadQueue,
  loadQueueFor,
  removeQueued,
  saveQueue,
  type QueuedMutation,
} from "../../lib/kaderOfflineQueue";
import {
  isSnapshotStale,
  patchSnapshotTask,
  readBriefSnapshot,
  readSnapshot,
  saveBriefSnapshot,
  saveTodaySnapshot,
  type TaskPatch,
} from "../../lib/offline/snapshot";
import { withDeadline } from "../../lib/offline/deadline";
import { isActionableStatus } from "./outcomes";

export type KaderDataSource = "live" | "cache" | "none";

const PREFETCH_LIMIT = 20;

/**
 * Data kader: ringkasan Hari Ini + daftar tugas + brief terpilih dipakai
 * bersama semua halaman kader. Saat jaringan hilang, data terakhir dibaca
 * dari snapshot perangkat (bukan dari cache HTTP API) dan UI menandainya
 * lewat `dataSource`/`lastSync`; mutasi tetap masuk antrean offline.
 */
export function useKaderData(user: PublicUser) {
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
  const [dataSource, setDataSource] = createSignal<KaderDataSource>("none");
  const [lastSync, setLastSync] = createSignal<string | null>(null);
  const [online, setOnline] = createSignal(
    typeof navigator === "undefined" ? true : navigator.onLine,
  );
  const [queueCount, setQueueCount] = createSignal(countQueueFor(user.id));
  const offlineStale = createMemo(
    () => dataSource() === "cache" && isSnapshotStale(lastSync()),
  );

  function refreshQueueCount() {
    setQueueCount(countQueueFor(user.id));
  }

  /**
   * Sinyal `online` bisa tertinggal setelah satu request gagal; keputusan
   * "jangan coba jaringan" memakai status browser agar tombol coba-sambung
   * tidak terkunci pada cache selamanya.
   */
  function browserOffline(): boolean {
    return typeof navigator !== "undefined" && !navigator.onLine;
  }

  function loadCachedToday(): KaderTaskList | null {
    const snapshot = readSnapshot(user.id);
    if (!snapshot) return null;
    setSummary(snapshot.summary);
    setTasks(snapshot.tasks);
    setDataSource("cache");
    setLastSync(snapshot.saved_at);
    setOnline(false);
    return snapshot.tasks;
  }

  async function reloadToday(): Promise<KaderTaskList> {
    setErr("");
    if (browserOffline()) {
      const cached = loadCachedToday();
      setLoading(false);
      if (cached) return cached;
      setErr(
        "Belum ada data tersimpan di perangkat. Sambungkan internet sekali untuk menyiapkan mode luring.",
      );
      return [];
    }
    try {
      const [s, t] = await withDeadline(
        Promise.all([
          kaderApi.summary(),
          kaderApi.tasksMine({ scope: "latest" }),
        ]),
      );
      const list = t.tasks ?? [];
      const savedAt = new Date().toISOString();
      setSummary(s);
      setTasks(list);
      setDataSource("live");
      setLastSync(savedAt);
      setOnline(true);
      saveTodaySnapshot({
        user_id: user.id,
        posyandu_id: user.posyandu_id,
        summary: s,
        tasks: list,
        saved_at: savedAt,
      });
      void prefetchBriefs(list);
      return list;
    } catch (e: any) {
      if (!isNetworkError(e)) {
        setErr(e?.message ?? "Gagal memuat tugas.");
        return [];
      }
      const cached = loadCachedToday();
      if (cached) return cached;
      setErr(
        "Tidak dapat terhubung dan belum ada data tersimpan di perangkat ini. Sambungkan internet sekali untuk menyiapkan mode luring.",
      );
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
      if (browserOffline()) {
        const cached = readBriefSnapshot(user.id, taskId);
        if (seq === briefSeq && cached) {
          setBrief(cached.data);
          return cached.data;
        }
        if (seq === briefSeq) setBrief(null);
        return null;
      }
      const b = await withDeadline(kaderApi.brief(taskId));
      if (seq !== briefSeq) return b; // respons tugas lama datang belakangan — jangan timpa yang terbaru
      setBrief(b);
      saveBriefSnapshot(user.id, taskId, b, new Date().toISOString());
      return b;
    } catch (e) {
      const networkFailure = isNetworkError(e);
      const cached = networkFailure ? readBriefSnapshot(user.id, taskId) : null;
      if (seq === briefSeq && cached) {
        setBrief(cached.data);
        setDataSource("cache");
        setOnline(false);
        return cached.data;
      }
      if (seq === briefSeq) setBrief(null);
      if (networkFailure) setOnline(false);
      return null;
    } finally {
      if (seq === briefSeq) setBriefLoading(false);
    }
  }

  let prefetching = false;
  let flushing = false;
  async function prefetchBriefs(list: KaderTaskList): Promise<void> {
    if (prefetching || browserOffline()) return;
    prefetching = true;
    try {
      const targets = list
        .filter((t) => isActionableStatus(t.status))
        .slice(0, PREFETCH_LIMIT);
      for (const t of targets) {
        if (readBriefSnapshot(user.id, t.id)) continue;
        try {
          const data = await withDeadline(kaderApi.brief(t.id));
          saveBriefSnapshot(user.id, t.id, data, new Date().toISOString());
        } catch (e) {
          if (isNetworkError(e)) {
            setOnline(false);
            break;
          }
        }
      }
    } finally {
      prefetching = false;
    }
  }

  /** Status optimistis setelah mutasi masuk antrean — server tetap kanonis. */
  function applyLocalTaskPatch(taskId: string, patch: TaskPatch): void {
    const savedAt = new Date().toISOString();
    setTasks((prev) =>
      prev.map((t) => (String(t.id) === taskId ? { ...t, ...patch } : t)),
    );
    patchSnapshotTask(user.id, taskId, patch, savedAt);
    setLastSync(savedAt);
  }

  async function loadWilayah(q: KaderChildrenQueryParams = {}) {
    try {
      const data = await kaderApi.children(q);
      setWilayah(data);
      return data;
    } catch (e: any) {
      if (isNetworkError(e)) setOnline(false);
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
      if (isNetworkError(e)) setOnline(false);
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

  /** Kirim semua antrian milik kader ini berurutan. Gagal jaringan = berhenti; penolakan server = item dibuang & dilaporkan. */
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

  onMount(() => {
    const update = () => {
      const wasOffline = !online();
      const nowOnline = navigator.onLine;
      setOnline(nowOnline);
      if (wasOffline && nowOnline) void reloadToday();
    };
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    onCleanup(() => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    });
  });

  // Sinyal tick dipertahankan untuk pola retry yang sama seperti useBidanData.
  const [tick, setTick] = createSignal(0);
  createEffect(() => {
    if (tick() > 0) untrack(reloadToday);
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
    dataSource,
    lastSync,
    offlineStale,
    online,
    queueCount,
    refreshQueueCount,
    reloadToday,
    loadBrief,
    loadWilayah,
    loadHistory,
    flushQueue,
    runQueued,
    run,
    applyLocalTaskPatch,
    tick,
    setTick,
  };
}
