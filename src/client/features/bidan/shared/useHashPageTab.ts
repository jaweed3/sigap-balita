import { createSignal, onCleanup, onMount } from "solid-js";
import type { PageTab } from "@client/features/bidan/shared/types";

const PAGE_TABS: PageTab[] = [
  "visits",
  "ibu",
  "vaksin",
  "referrals",
  "eval",
  "import",
  "import-validation",
  "agent",
  "settings",
  "panduan",
];

function parseHash(): { tab: PageTab; param: string } {
  if (typeof location === "undefined") return { tab: "visits", param: "" };
  const h = location.hash.replace(/^#\/?/, "");
  // Halaman detail berparameter: #/import-validation/<importRunId>
  if (h === "import-validation" || h.startsWith("import-validation/")) {
    return {
      tab: "import-validation",
      param: h.slice("import-validation".length).replace(/^\//, ""),
    };
  }
  return {
    tab: PAGE_TABS.includes(h as PageTab) ? (h as PageTab) : "visits",
    param: "",
  };
}

/**
 * Tab aktif dashboard bidan disimpan di URL hash (#/ibu, #/vaksin, …)
 * supaya refresh / tombol back-forward / salin link tetap mendarat di
 * halaman yang sama — bukan selalu balik ke dashboard.
 * `param` membawa id untuk tab berparameter (import-validation).
 */
export function useHashPageTab() {
  const initial = parseHash();
  const [page, setPage] = createSignal<PageTab>(initial.tab);
  const [param, setParam] = createSignal(initial.param);

  function goToPage(next: PageTab, nextParam?: string) {
    setPage(next);
    setParam(nextParam ?? "");
    const target = `#/${next}${nextParam ? `/${nextParam}` : ""}`;
    if (typeof location !== "undefined" && location.hash !== target) {
      history.pushState(null, "", target);
    }
  }

  onMount(() => {
    const onHashChange = () => {
      const next = parseHash();
      if (next.tab !== page()) setPage(next.tab);
      if (next.param !== param()) setParam(next.param);
    };
    window.addEventListener("hashchange", onHashChange);
    onCleanup(() => window.removeEventListener("hashchange", onHashChange));
  });

  return { page, goToPage, param };
}
