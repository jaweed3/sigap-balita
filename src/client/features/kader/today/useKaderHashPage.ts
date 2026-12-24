import { createSignal, onCleanup, onMount } from "solid-js";
import type { KaderPage } from "./pageTitles";

export const KADER_PAGES: KaderPage[] = [
  "hari",
  "wilayah",
  "riwayat",
  "pengaturan",
  "panduan",
];

/** "#/kader/wilayah" -> "wilayah"; hash lain/asing -> halaman hari ini. */
export function parseKaderHash(hash: string): KaderPage {
  const h = hash.replace(/^#\/?/, "");
  const page = h.startsWith("kader/") ? h.slice("kader/".length) : "";
  return KADER_PAGES.includes(page as KaderPage) ? (page as KaderPage) : "hari";
}

export function kaderHashFor(page: KaderPage): string {
  return `#/kader/${page}`;
}

/**
 * Halaman kader di URL hash (UNIDA-517), seperti tab bidan: refresh dan
 * tombol back tidak lagi membuang kader ke halaman hari ini.
 */
export function useKaderHashPage() {
  const [page, setPageSignal] = createSignal<KaderPage>(
    typeof location === "undefined" ? "hari" : parseKaderHash(location.hash),
  );

  function setPage(next: KaderPage) {
    setPageSignal(next);
    const target = kaderHashFor(next);
    if (typeof location !== "undefined" && location.hash !== target) {
      history.pushState(null, "", target);
    }
  }

  onMount(() => {
    const onHashChange = () => {
      const next = parseKaderHash(location.hash);
      if (next !== page()) setPageSignal(next);
    };
    window.addEventListener("hashchange", onHashChange);
    onCleanup(() => window.removeEventListener("hashchange", onHashChange));
  });

  return { page, setPage };
}
