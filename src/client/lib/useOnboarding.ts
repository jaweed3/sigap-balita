import { createSignal } from "solid-js";

/**
 * State onboarding pertama yang disimpan di localStorage, dipakai
 * BidanView & KaderView. `show` mulai true selama kunci belum ada;
 * `reopened` menandai onboarding dibuka ulang dari tombol bantuan.
 */
export function useOnboarding(storageKey: string) {
  const [show, setShow] = createSignal(
    typeof localStorage !== "undefined" && !localStorage.getItem(storageKey),
  );
  const [reopened, setReopened] = createSignal(false);

  function close() {
    if (typeof localStorage !== "undefined")
      localStorage.setItem(storageKey, "1");
    setShow(false);
    setReopened(false);
  }

  function reopen() {
    setReopened(true);
    setShow(true);
  }

  return { show, reopened, close, reopen };
}
