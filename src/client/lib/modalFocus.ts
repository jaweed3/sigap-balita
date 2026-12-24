/** Logika murni focus-trap modal (UNIDA-503), terpisah agar teruji. */

/**
 * Indeks fokus berikutnya saat Tab/Shift+Tab di dalam modal.
 * current = -1 bila fokus sedang di luar daftar (mis. di kartu modal).
 */
export function nextTrapIndex(
  current: number,
  count: number,
  shiftKey: boolean,
): number {
  if (count <= 0) return -1;
  if (current < 0) return shiftKey ? count - 1 : 0;
  return shiftKey ? (current - 1 + count) % count : (current + 1) % count;
}

export const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled]):not([type='hidden'])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

/** Elemen yang bisa difokus di dalam root, yang benar-benar terlihat. */
export function focusableWithin(root: HTMLElement): HTMLElement[] {
  return Array.from(
    root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
  ).filter(
    (el) =>
      !el.hasAttribute("disabled") &&
      el.getAttribute("aria-hidden") !== "true" &&
      el.getClientRects().length > 0,
  );
}
