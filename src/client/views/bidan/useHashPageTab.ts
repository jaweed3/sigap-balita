import { createSignal, onCleanup, onMount } from "solid-js";
import type { PageTab } from "./types";

const PAGE_TABS: PageTab[] = [
  "visits",
  "ibu",
  "vaksin",
  "referrals",
  "eval",
  "import",
  "agent",
  "settings",
  "panduan",
];

function pageFromHash(): PageTab {
  if (typeof location === "undefined") return "visits";
  const h = location.hash.replace(/^#\/?/, "");
  return PAGE_TABS.includes(h as PageTab) ? (h as PageTab) : "visits";
}

/**
 * Tab aktif dashboard bidan disimpan di URL hash (#/ibu, #/vaksin, …)
 * supaya refresh / tombol back-forward / salin link tetap mendarat di
 * halaman yang sama — bukan selalu balik ke dashboard.
 */
export function useHashPageTab() {
  const [page, setPage] = createSignal<PageTab>(pageFromHash());

  function goToPage(next: PageTab) {
    setPage(next);
    const target = `#/${next}`;
    if (typeof location !== "undefined" && location.hash !== target) {
      history.pushState(null, "", target);
    }
  }

  onMount(() => {
    const onHashChange = () => {
      const next = pageFromHash();
      if (next !== page()) setPage(next);
    };
    window.addEventListener("hashchange", onHashChange);
    onCleanup(() => window.removeEventListener("hashchange", onHashChange));
  });

  return { page, goToPage };
}
