import { createSignal } from "solid-js";

/** Kunci onboarding per pengguna: petugas kedua di browser sama tetap dapat tur. */
export function onboardingKey(baseKey: string, userId?: string | null): string {
  return userId ? `${baseKey}:${userId}` : baseKey;
}

/**
 * State onboarding pertama yang disimpan di localStorage, dipakai
 * BidanView & KaderView. `show` mulai true selama kunci per-pengguna
 * belum ada; `reopened` menandai onboarding dibuka ulang dari bantuan.
 * Kunci lama per-browser sengaja tidak diwarisi (UNIDA-519) supaya
 * petugas kedua tidak kehilangan tur; pengguna lama melihatnya sekali lagi.
 */
export function useOnboarding(baseKey: string, userId?: string | null) {
  const storageKey = onboardingKey(baseKey, userId);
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
