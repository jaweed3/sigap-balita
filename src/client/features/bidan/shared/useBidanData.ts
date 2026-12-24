import { createEffect, createSignal } from "solid-js";
import { bidanApi } from "@client/api";
import type { Feedback } from "@client/components/FeedbackPopup";

/**
 * Data dashboard bidan (summary + evaluasi) dan aksi mutasi bersama.
 * `act` menjalankan satu mutasi, me-reset state popup/konfirmasi, lalu
 * SELALU menampilkan hasilnya sebagai FeedbackPopup timed — tidak ada
 * lagi banner sukses/gagal di atas halaman untuk aksi apa pun.
 * `err` hanya untuk kegagalan muat awal (halaman ErrorPage + retry).
 */
export function useBidanData() {
  const [data, setData] = createSignal<any>(null);
  const [evalData, setEvalData] = createSignal<any>(null);
  const [err, setErr] = createSignal("");
  const [feedback, setFeedback] = createSignal<Feedback | null>(null);
  const [busy, setBusy] = createSignal(false);
  const [tick, setTick] = createSignal(0);
  const [postponing, setPostponing] = createSignal<string | null>(null);
  const [reason, setReason] = createSignal("");
  const [confirmClose, setConfirmClose] = createSignal(false);
  const [confirmReset, setConfirmReset] = createSignal(false);

  async function reload() {
    setErr("");
    try {
      const [s, ev] = await Promise.all([
        bidanApi.summary(),
        bidanApi.evaluation(),
      ]);
      setData(s);
      setEvalData(ev);
    } catch (e: any) {
      setErr(e?.message ?? "Gagal memuat data.");
    }
  }

  createEffect(() => {
    tick();
    reload();
  });

  async function act(fn: () => Promise<unknown>, ok: string) {
    setBusy(true);
    try {
      await fn();
      setPostponing(null);
      setReason("");
      setConfirmClose(false);
      setConfirmReset(false);
      setTick((n) => n + 1);
      setFeedback({ kind: "success", message: ok, key: Date.now() });
    } catch (e: any) {
      const message = e?.message ?? "Aksi gagal.";
      setFeedback({ kind: "error", message, key: Date.now() });
    } finally {
      setBusy(false);
    }
  }

  return {
    data,
    evalData,
    err,
    feedback,
    busy,
    tick,
    setTick,
    setErr,
    setFeedback,
    postponing,
    setPostponing,
    reason,
    setReason,
    confirmClose,
    setConfirmClose,
    confirmReset,
    setConfirmReset,
    act,
  };
}
