import { createEffect, createMemo, createSignal, onCleanup } from "solid-js";
import type { Accessor } from "solid-js";
import { api, bidanApi, kaderApi, unwrap } from "@client/api";
import { playSlide } from "@client/lib/sfx";
import type { Role } from "@shared/types";
import {
  ACTION_CATALOG,
  actionScore,
  type AgentActionDef,
  type SearchItem,
} from "@client/components/agentMode/catalog";
import { prefersReducedMotion } from "@client/components/agentMode/helpers";

interface AgentSearchOptions {
  role: Accessor<Role>;
  goToHash: (hash: string) => void;
  /** Dipanggil saat item pencarian dipilih — sesi tanya lama dibersihkan
   *  agar jejak jawaban sebelumnya tidak tertinggal di bawah popup. */
  onSearchPick?: () => void;
}

/** Mesin pencarian mode agen: balita + aksi, navigasi dropdown, popup terpilih. */
export function createAgentSearch(opts: AgentSearchOptions) {
  const [question, setQuestion] = createSignal("");
  const [childResults, setChildResults] = createSignal<any[]>([]);
  const [searching, setSearching] = createSignal(false);
  const [dropdownOpen, setDropdownOpen] = createSignal(false);
  const [activeIndex, setActiveIndex] = createSignal(0);
  const [selectedChild, setSelectedChild] = createSignal<any | null>(null);
  // Detail penuh balita terpilih (endpoint detail bidan): daftar hasil
  // search sekarang ramping (tanpa telepon ibu, tugas aktif, riwayat),
  // jadi popup melengkapinya dari sini begitu balita dipilih.
  const [childDetail, setChildDetail] = createSignal<any | null>(null);
  createEffect(() => {
    const s = selectedChild();
    if (!s) {
      setChildDetail(null);
      return;
    }
    if (opts.role() !== "BIDAN" || !s.id) return;
    const id = s.id;
    void bidanApi
      .childDetail(id)
      .then((d: any) => {
        if (selectedChild()?.id === id) setChildDetail(d);
      })
      .catch(() => {
        // Gagal memuat detail — popup tetap tampil dengan data daftar.
      });
  });
  const popupChild = () => {
    const s = selectedChild();
    if (!s) return null;
    const d = childDetail();
    return d && d.id === s.id ? { ...s, ...d } : s;
  };

  let inputRef: HTMLInputElement | undefined;
  let dropdownRef: HTMLDivElement | undefined;
  let debounceTimer: ReturnType<typeof setTimeout> | undefined;
  let requestSeq = 0;

  function setInputRef(el: HTMLInputElement) {
    inputRef = el;
  }

  function focusInput() {
    inputRef?.focus();
  }

  function setDropdownRef(el: HTMLDivElement) {
    dropdownRef = el;
  }

  const actionResults = createMemo(() => {
    if (opts.role() !== "BIDAN") return [] as AgentActionDef[];
    const q = question().trim();
    if (!q) return [] as AgentActionDef[];
    return ACTION_CATALOG.map((a) => ({ a, score: actionScore(a, q) }))
      .filter((x) => x.score > 0)
      .sort((x, y) => y.score - x.score)
      .slice(0, 3)
      .map((x) => x.a);
  });

  const items = createMemo<SearchItem[]>(() => [
    ...childResults().map((child): SearchItem => ({ kind: "child", child })),
    ...actionResults().map((action): SearchItem => ({
      kind: "action",
      action,
    })),
  ]);

  function scrollActiveIntoView() {
    requestAnimationFrame(() => {
      dropdownRef
        ?.querySelector(`[data-agent-opt="${activeIndex()}"]`)
        ?.scrollIntoView({ block: "nearest" });
    });
  }

  function moveActive(delta: 1 | -1) {
    const n = items().length;
    if (!n) return;
    setActiveIndex((i) => (i + delta + n) % n);
    scrollActiveIntoView();
  }

  const itemsCount = () => items().length;

  async function runSearch(q: string) {
    const seq = ++requestSeq;
    setSearching(true);
    try {
      const res =
        opts.role() === "BIDAN"
          ? await unwrap(
              (api.api as any).children.get({
                query: { q, perPage: 6, page: 1 },
              }) as any,
            )
          : await kaderApi.children({ q, perPage: 6, page: 1 });
      if (seq !== requestSeq) return; // jawaban basi — abaikan
      setChildResults(res?.children ?? []);
      setActiveIndex(0);
    } catch {
      if (seq === requestSeq) setChildResults([]);
    } finally {
      if (seq === requestSeq) setSearching(false);
    }
  }

  function onSearchInput(value: string) {
    setQuestion(value);
    if (selectedChild()) setSelectedChild(null);
    const q = value.trim();
    clearTimeout(debounceTimer);
    if (!q) {
      requestSeq++; // batalkan pencarian yang sedang terbang
      setChildResults([]);
      setSearching(false);
      setDropdownOpen(false);
      return;
    }
    setDropdownOpen(true);
    setActiveIndex(0);
    debounceTimer = setTimeout(() => void runSearch(q), 120);
  }

  function selectItem(item: SearchItem) {
    opts.onSearchPick?.();
    if (item.kind === "child") {
      playSlide();
      setSelectedChild(item.child);
      setDropdownOpen(false);
      focusInput();
    } else {
      opts.goToHash(item.action.hash);
    }
  }

  /** Pilih balita dari kartu hasil tanya-jawab, lalu gulir ke popup-nya. */
  function pickChild(c: any) {
    setSelectedChild(c);
    requestAnimationFrame(() =>
      document.querySelector(".agent-child-popup")?.scrollIntoView({
        block: "nearest",
        behavior: prefersReducedMotion() ? "auto" : "smooth",
      }),
    );
  }

  const showDropdown = () =>
    dropdownOpen() && question().trim().length > 0 && !selectedChild();

  /** Bersihkan keadaan pencarian untuk giliran tanya baru. */
  function clearForAsk() {
    setQuestion("");
    setChildResults([]);
    setDropdownOpen(false);
    setSelectedChild(null);
  }

  /** Kembalikan pencarian ke nol saat mode ditutup. */
  function reset() {
    requestSeq++;
    setQuestion("");
    setChildResults([]);
    setSelectedChild(null);
    setDropdownOpen(false);
    setActiveIndex(0);
  }

  onCleanup(() => {
    clearTimeout(debounceTimer);
  });

  return {
    question,
    setQuestion,
    childResults,
    searching,
    dropdownOpen,
    setDropdownOpen,
    activeIndex,
    setActiveIndex,
    selectedChild,
    setSelectedChild,
    childDetail,
    popupChild,
    actionResults,
    items,
    itemsCount,
    moveActive,
    runSearch,
    onSearchInput,
    selectItem,
    pickChild,
    showDropdown,
    inputRef: setInputRef,
    focusInput,
    dropdownRef: setDropdownRef,
    clearForAsk,
    reset,
  };
}
