import { onCleanup, onMount, type JSX } from "solid-js";
import { focusableWithin, nextTrapIndex } from "../lib/modalFocus";

/**
 * Modal bersama (UNIDA-503): fokus awal, focus trap Tab/Shift+Tab,
 * latar inert, Escape menutup yang teratas saja, fokus kembali ke
 * pemicu saat ditutup, dan scroll latar dikunci.
 *
 * Elemen di luar modal yang memang harus tetap hidup di atasnya
 * (popup feedback) ditandai data-modal-exempt.
 */

interface ModalEntry {
  el: HTMLElement;
  onClose: () => void;
  previouslyFocused: HTMLElement | null;
  trap: boolean;
  inert: boolean;
  escape: boolean;
}

const stack: ModalEntry[] = [];
let inerted: { el: HTMLElement; inert: boolean; ariaHidden: string | null }[] =
  [];
let savedBodyOverflow: string | null = null;

function restoreInert() {
  for (const rec of inerted) {
    rec.el.inert = rec.inert;
    if (rec.ariaHidden === null) rec.el.removeAttribute("aria-hidden");
    else rec.el.setAttribute("aria-hidden", rec.ariaHidden);
  }
  inerted = [];
}

/** Inert-kan semua yang bukan jalur ke modal teratas (dan bukan exempt). */
function applyInert() {
  restoreInert();
  const top = [...stack].reverse().find((m) => m.inert);
  if (!top) return;
  let node: HTMLElement = top.el;
  while (node.parentElement && node !== document.body) {
    const parent = node.parentElement;
    for (const sibling of Array.from(parent.children)) {
      if (sibling === node) continue;
      if (!(sibling instanceof HTMLElement)) continue;
      if (sibling.hasAttribute("data-modal-exempt")) continue;
      if (sibling.tagName === "SCRIPT" || sibling.tagName === "STYLE") continue;
      inerted.push({
        el: sibling,
        inert: sibling.inert,
        ariaHidden: sibling.getAttribute("aria-hidden"),
      });
      sibling.inert = true;
      sibling.setAttribute("aria-hidden", "true");
    }
    node = parent;
  }
}

function syncBodyScroll() {
  if (stack.some((m) => m.inert)) {
    if (savedBodyOverflow === null) {
      savedBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
    }
  } else if (savedBodyOverflow !== null) {
    document.body.style.overflow = savedBodyOverflow;
    savedBodyOverflow = null;
  }
}

function onDocumentKeyDown(e: KeyboardEvent) {
  const top = stack[stack.length - 1];
  if (!top) return;
  // Popup exempt (feedback) mengelola tombolnya sendiri.
  if (
    e.target instanceof HTMLElement &&
    e.target.closest("[data-modal-exempt]")
  )
    return;
  if (e.key === "Escape" && top.escape) {
    e.preventDefault();
    top.onClose();
    return;
  }
  if (e.key !== "Tab" || !top.trap) return;
  const items = focusableWithin(top.el);
  e.preventDefault();
  if (items.length === 0) {
    top.el.focus({ preventScroll: true });
    return;
  }
  const current = items.indexOf(document.activeElement as HTMLElement);
  items[nextTrapIndex(current, items.length, e.shiftKey)]?.focus({
    preventScroll: true,
  });
}

export interface ModalFocusOptions {
  /** Default true. Matikan untuk popup non-modal di dalam modal lain. */
  trap?: boolean;
  inert?: boolean;
  escape?: boolean;
  /**
   * "field": [data-autofocus] lalu field form pertama lalu kartu.
   * "container": kartu modal (pembaca layar membaca label dialog).
   * "none": jangan rebut fokus (pemanggil mengatur sendiri).
   */
  initialFocus?: "field" | "container" | "none";
}

/**
 * Pasang manajemen fokus ke elemen dialog yang sudah ada.
 * getEl dipanggil saat mount; elemen harus sudah ter-render.
 */
export function useModalFocus(
  getEl: () => HTMLElement | undefined,
  onClose: () => void,
  options: ModalFocusOptions = {},
) {
  onMount(() => {
    const el = getEl();
    if (!el) return;
    const entry: ModalEntry = {
      el,
      onClose,
      previouslyFocused:
        document.activeElement instanceof HTMLElement &&
        document.activeElement !== document.body
          ? document.activeElement
          : null,
      trap: options.trap ?? true,
      inert: options.inert ?? true,
      escape: options.escape ?? true,
    };
    if (stack.length === 0)
      document.addEventListener("keydown", onDocumentKeyDown, true);
    stack.push(entry);
    applyInert();
    syncBodyScroll();

    const mode = options.initialFocus ?? "field";
    if (mode !== "none") {
      const target =
        mode === "field"
          ? (el.querySelector<HTMLElement>("[data-autofocus]") ??
            el.querySelector<HTMLElement>(
              "input:not([disabled]):not([type='hidden']), select:not([disabled]), textarea:not([disabled])",
            ) ??
            el)
          : el;
      target.focus({ preventScroll: true });
    }

    onCleanup(() => {
      const idx = stack.indexOf(entry);
      if (idx >= 0) stack.splice(idx, 1);
      if (stack.length === 0)
        document.removeEventListener("keydown", onDocumentKeyDown, true);
      applyInert();
      syncBodyScroll();
      const prev = entry.previouslyFocused;
      if (prev?.isConnected && !prev.closest("[inert]")) {
        prev.focus({ preventScroll: true });
      }
    });
  });
}

export default function Modal(props: {
  label?: string;
  labelledBy?: string;
  backdropClass?: string;
  cardClass?: string;
  cardStyle?: JSX.CSSProperties;
  /** Default true; matikan bila tutup harus lewat tombol (mis. dirty-check
   *  tetap jalan karena onClose yang memutuskan). */
  closeOnBackdrop?: boolean;
  /** "field" (default) untuk modal form; "container" untuk modal detail
   *  agar label dialog terbaca dan tampilan tidak melompat ke field dalam. */
  initialFocus?: "field" | "container";
  onClose: () => void;
  children: JSX.Element;
}) {
  let backdrop: HTMLDivElement | undefined;
  useModalFocus(() => backdrop, props.onClose, {
    initialFocus: props.initialFocus ?? "field",
  });
  return (
    // biome-ignore lint/a11y/noNoninteractiveElementInteractions: backdrop klik-untuk-tutup; padanan keyboardnya Escape global di useModalFocus
    // biome-ignore lint/a11y/useKeyWithClickEvents: Escape ditangani useModalFocus, bukan elemen ini
    <div
      ref={backdrop}
      class={props.backdropClass ?? "modal-backdrop"}
      role="dialog"
      aria-modal="true"
      aria-label={props.label}
      aria-labelledby={props.labelledBy}
      tabIndex={-1}
      onClick={(e) => {
        if ((props.closeOnBackdrop ?? true) && e.target === e.currentTarget)
          props.onClose();
      }}
    >
      <div
        class={props.cardClass ?? "modal-card"}
        style={props.cardStyle}
        tabIndex={-1}
      >
        {props.children}
      </div>
    </div>
  );
}
