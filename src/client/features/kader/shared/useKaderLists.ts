import { createSignal, type Setter } from "solid-js";
import { kaderApi, type KaderChildrenQueryParams } from "@client/api";
import type { Feedback } from "@client/components/FeedbackPopup";
import { isNetworkError } from "@client/lib/kaderOfflineQueue";

export interface KaderListsDeps {
  setOnline: Setter<boolean>;
  setFeedback: Setter<Feedback | null>;
}

/** Daftar Wilayah Saya + Riwayat — dimuat malas oleh navigasi halaman kader. */
export function useKaderLists(deps: KaderListsDeps) {
  const { setOnline, setFeedback } = deps;
  const [wilayah, setWilayah] = createSignal<any>(null);
  const [historyTasks, setHistoryTasks] = createSignal<any[]>([]);
  const [historyLoaded, setHistoryLoaded] = createSignal(false);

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

  return { wilayah, historyTasks, historyLoaded, loadWilayah, loadHistory };
}
