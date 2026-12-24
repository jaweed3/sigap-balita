import { createMemo, createSignal } from "solid-js";
import type { PublicUser } from "@shared/types";
import { kaderApi } from "@client/api";
import type { KaderTaskList } from "@client/lib/api/summaryTypes";
import { isNetworkError } from "@client/lib/kaderOfflineQueue";
import {
  isSnapshotStale,
  patchSnapshotTask,
  readBriefSnapshot,
  readSnapshot,
  saveBriefSnapshot,
  saveTodaySnapshot,
  type TaskPatch,
} from "@client/lib/offline/snapshot";
import { withDeadline } from "@client/lib/offline/deadline";
import { isActionableStatus } from "@client/features/kader/task-detail/outcomes";

export type KaderDataSource = "live" | "cache" | "none";

const PREFETCH_LIMIT = 20;

/** Status browser langsung — sinyal `online` bisa tertinggal setelah request gagal. */
export function browserOffline(): boolean {
  return typeof navigator !== "undefined" && !navigator.onLine;
}

/**
 * Data Hari Ini + brief terpilih. Saat jaringan hilang, data terakhir
 * dibaca dari snapshot perangkat (bukan dari cache HTTP API) dan UI
 * menandainya lewat `dataSource`/`lastSync`.
 */
export function useKaderToday(user: PublicUser) {
  const [summary, setSummary] = createSignal<any>(null);
  const [tasks, setTasks] = createSignal<any[]>([]);
  const [brief, setBrief] = createSignal<any>(null);
  const [briefLoading, setBriefLoading] = createSignal(false);
  const [err, setErr] = createSignal("");
  const [loading, setLoading] = createSignal(true);
  const [dataSource, setDataSource] = createSignal<KaderDataSource>("none");
  const [lastSync, setLastSync] = createSignal<string | null>(null);
  const [online, setOnline] = createSignal(
    typeof navigator === "undefined" ? true : navigator.onLine,
  );
  const offlineStale = createMemo(
    () => dataSource() === "cache" && isSnapshotStale(lastSync()),
  );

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
    } catch (e: any) {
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

  return {
    summary,
    tasks,
    brief,
    briefLoading,
    err,
    setErr,
    loading,
    setLoading,
    dataSource,
    lastSync,
    offlineStale,
    online,
    setOnline,
    reloadToday,
    loadBrief,
    applyLocalTaskPatch,
  };
}
