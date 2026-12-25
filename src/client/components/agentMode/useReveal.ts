import { createSignal, onCleanup } from "solid-js";
import { playWhoosh, playWhooshDown } from "@client/lib/sfx";
import {
  REVEAL_MS,
  prefersReducedMotion,
} from "@client/components/agentMode/helpers";

interface RevealOptions {
  focusInput: () => void;
  onReset: () => void;
}

/** Buka/tutup mode agen (circular reveal dari posisi FAB). */
export function createReveal(opts: RevealOptions) {
  const [mounted, setMounted] = createSignal(false);
  const [revealed, setRevealed] = createSignal(false);
  const [origin, setOrigin] = createSignal({ x: 0, y: 0, r: 0 });

  let fabRef: HTMLButtonElement | undefined;
  let closeTimer: ReturnType<typeof setTimeout> | undefined;
  let focusTimer: ReturnType<typeof setTimeout> | undefined;

  function setFabRef(el: HTMLButtonElement) {
    fabRef = el;
  }

  function buttonCenter() {
    const rect = fabRef?.getBoundingClientRect();
    const x = rect ? rect.left + rect.width / 2 : window.innerWidth - 50;
    const y = rect ? rect.top + rect.height / 2 : window.innerHeight - 50;
    const r =
      Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y),
      ) + 80;
    return { x, y, r };
  }

  function open() {
    if (mounted()) return;
    playWhoosh();
    clearTimeout(closeTimer);
    setOrigin(buttonCenter());
    setMounted(true);
    document.body.style.overflow = "hidden";
    requestAnimationFrame(() => {
      requestAnimationFrame(() => setRevealed(true));
    });
    focusTimer = setTimeout(() => opts.focusInput(), 180);
  }

  function close() {
    if (!mounted() || !revealed()) return;
    playWhooshDown();
    setRevealed(false);
    clearTimeout(focusTimer);
    const ms = prefersReducedMotion() ? 0 : REVEAL_MS;
    closeTimer = setTimeout(() => {
      setMounted(false);
      document.body.style.overflow = "";
      // Mode dibuka selalu dari nol: query & hasil sesi lalu dibersihkan.
      opts.onReset();
      fabRef?.focus();
    }, ms);
  }

  /** Buka halaman dashboard normal (hash route bidan) lalu pulang dari mode agen. */
  function goToHash(hash: string) {
    close();
    if (typeof location !== "undefined" && location.hash !== hash) {
      location.hash = hash;
    }
  }

  onCleanup(() => {
    clearTimeout(closeTimer);
    clearTimeout(focusTimer);
    document.body.style.overflow = "";
  });

  const clipPath = () =>
    `circle(${revealed() ? origin().r : 0}px at ${origin().x}px ${origin().y}px)`;

  return {
    mounted,
    revealed,
    origin,
    setFabRef,
    open,
    close,
    goToHash,
    clipPath,
  };
}
