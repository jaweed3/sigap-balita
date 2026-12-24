import {
  createEffect,
  createSignal,
  onCleanup,
  onMount,
  untrack,
} from "solid-js";
import type { PublicUser } from "@shared/types";
import type { Feedback } from "@client/components/FeedbackPopup";
import { useKaderToday } from "@client/features/kader/today/useKaderToday";
import { useKaderQueue } from "@client/features/kader/shared/useKaderQueue";
import { useKaderLists } from "@client/features/kader/shared/useKaderLists";

export type { KaderDataSource } from "@client/features/kader/today/useKaderToday";

/**
 * Data kader: ringkasan Hari Ini + daftar tugas + brief terpilih dipakai
 * bersama semua halaman kader. Saat jaringan hilang, data terakhir dibaca
 * dari snapshot perangkat (bukan dari cache HTTP API) dan UI menandainya
 * lewat `dataSource`/`lastSync`; mutasi tetap masuk antrean offline.
 * Implementasi dipecah: useKaderToday (data+brief), useKaderQueue
 * (antrean offline), useKaderLists (wilayah+riwayat).
 */
export function useKaderData(user: PublicUser) {
  const [feedback, setFeedback] = createSignal<Feedback | null>(null);
  const today = useKaderToday(user);
  const queue = useKaderQueue({
    user,
    setOnline: today.setOnline,
    setFeedback,
    reloadToday: today.reloadToday,
  });
  const lists = useKaderLists({
    setOnline: today.setOnline,
    setFeedback,
  });

  onMount(() => {
    const update = () => {
      const wasOffline = !today.online();
      const nowOnline = navigator.onLine;
      today.setOnline(nowOnline);
      if (wasOffline && nowOnline) void today.reloadToday();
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
    if (tick() > 0) untrack(today.reloadToday);
  });

  return {
    summary: today.summary,
    tasks: today.tasks,
    brief: today.brief,
    briefLoading: today.briefLoading,
    wilayah: lists.wilayah,
    historyTasks: lists.historyTasks,
    historyLoaded: lists.historyLoaded,
    err: today.err,
    setErr: today.setErr,
    feedback,
    setFeedback,
    busy: queue.busy,
    loading: today.loading,
    setLoading: today.setLoading,
    dataSource: today.dataSource,
    lastSync: today.lastSync,
    offlineStale: today.offlineStale,
    online: today.online,
    queueCount: queue.queueCount,
    refreshQueueCount: queue.refreshQueueCount,
    reloadToday: today.reloadToday,
    loadBrief: today.loadBrief,
    loadWilayah: lists.loadWilayah,
    loadHistory: lists.loadHistory,
    flushQueue: queue.flushQueue,
    runQueued: queue.runQueued,
    run: queue.run,
    applyLocalTaskPatch: today.applyLocalTaskPatch,
    tick,
    setTick,
  };
}
