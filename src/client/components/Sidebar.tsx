import {
  createEffect,
  For,
  onCleanup,
  onMount,
  Show,
  type JSX,
} from "solid-js";
import type { PublicUser } from "@shared/types";
import { IconChevron, IconLogout } from "@client/components/Icons";
import mascotHello from "@client/assets/mascot-hello.webp";

export interface NavItem {
  id: string;
  label: string;
  icon?: JSX.Element;
  badge?: number;
  warn?: boolean;
  /** Label section baru yang ditampilkan di atas item ini (mis. "Panduan"). */
  section?: string;
}

export default function Sidebar(props: {
  user: PublicUser;
  items: NavItem[];
  activeId: string;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  onSelect: (id: string) => void;
  onLogout: () => void;
}) {
  const displayName = () =>
    props.user.display_name.replace(/\s*\(sintetis\)\s*$/i, "");

  const initials = () =>
    displayName()
      .split(" ")
      .slice(0, 2)
      .map((w) => w[0])
      .join("")
      .toUpperCase();

  // Di HP nav adalah satu baris yang bisa digeser — pastikan item aktif
  // selalu terlihat tanpa bidan/kader harus menggeser sendiri.
  function scrollActiveIntoView() {
    const nav = document.querySelector<HTMLElement>(".sidebar-nav");
    if (!nav || nav.scrollWidth <= nav.clientWidth) return;
    const active = nav.querySelector<HTMLElement>(".nav-item.active");
    if (!active) return;
    const left =
      active.getBoundingClientRect().left -
      nav.getBoundingClientRect().left +
      nav.scrollLeft -
      12;
    nav.scrollTo({ left: Math.max(0, left), behavior: "instant" });
  }
  createEffect(() => {
    props.activeId;
    scrollActiveIntoView();
  });
  onMount(() => {
    // Ukur setelah layout stabil (font/badge selesai) — pengukuran terlalu
    // awal menghasilkan scroll yang kurang jauh di nav satu baris mobile.
    // Font web bisa menukar metrik setelah mount, jadi ulangi sebentar.
    const raf1 = requestAnimationFrame(() =>
      requestAnimationFrame(scrollActiveIntoView),
    );
    const t1 = setTimeout(scrollActiveIntoView, 300);
    const t2 = setTimeout(scrollActiveIntoView, 900);
    document.fonts?.ready.then(() => scrollActiveIntoView()).catch(() => {});
    window.addEventListener("resize", scrollActiveIntoView);
    onCleanup(() => {
      cancelAnimationFrame(raf1);
      clearTimeout(t1);
      clearTimeout(t2);
      window.removeEventListener("resize", scrollActiveIntoView);
    });
  });

  return (
    <aside class={`sidebar ${props.collapsed ? "collapsed" : ""}`}>
      <div class="sidebar-top">
        <div class="sidebar-brand">
          <div class="brand-mark" title="SigapBalita">
            <img
              src={mascotHello}
              alt="Maskot SigapBalita"
              class="brand-mark-img"
              width="36"
              height="36"
            />
          </div>
          {/* Selalu di DOM: MODE DEMO wajib terlihat walau terlipat/mobile;
              CSS yang menyembunyikan judul secara visual saat terlipat. */}
          <div class="brand-copy">
            <div class="brand-title">SigapBalita</div>
            <div class="brand-sub">
              {props.user.posyandu_name || "Posyandu"}
            </div>
            <Show when={props.user.is_demo}>
              <div class="sidebar-demo-badge">MODE DEMO</div>
            </Show>
          </div>
          <Show when={props.onToggleCollapse}>
            <button
              type="button"
              class="collapse-btn"
              title={props.collapsed ? "Perluas sidebar" : "Kecilkan sidebar"}
              aria-label={
                props.collapsed ? "Perluas sidebar" : "Kecilkan sidebar"
              }
              aria-expanded={!props.collapsed}
              onClick={() => props.onToggleCollapse?.()}
            >
              <IconChevron right={props.collapsed} />
            </button>
          </Show>
        </div>

        <div class="sidebar-section-label">Menu</div>
        <nav class="sidebar-nav" aria-label="Navigasi utama">
          <For each={props.items}>
            {(item, i) => (
              <>
                <Show
                  when={
                    item.section &&
                    item.section !== props.items[i() - 1]?.section
                  }
                >
                  <div
                    class="sidebar-section-label"
                    style={{ "margin-top": "16px" }}
                  >
                    {item.section}
                  </div>
                </Show>
                <button
                  type="button"
                  title={item.label}
                  aria-label={
                    item.badge !== undefined && item.badge > 0
                      ? `${item.label}, ${item.badge} item perlu perhatian`
                      : item.label
                  }
                  aria-current={props.activeId === item.id ? "page" : undefined}
                  class={`nav-item ${props.activeId === item.id ? "active" : ""}`}
                  onClick={() => props.onSelect(item.id)}
                >
                  <span class="nav-item-label">
                    <Show when={item.icon}>{item.icon}</Show>
                    <span class="nav-label">{item.label}</span>
                  </span>
                  <Show when={item.badge !== undefined && item.badge > 0}>
                    <span
                      class={`nav-badge num ${item.warn ? "warn" : ""}`}
                      aria-hidden="true"
                    >
                      {item.badge}
                    </span>
                  </Show>
                </button>
              </>
            )}
          </For>
        </nav>
      </div>

      <div class="sidebar-footer">
        <div class="user-card" title={displayName()}>
          <div class="user-avatar">{initials()}</div>
          <div class="user-copy">
            <div class="user-name">{displayName()}</div>
            <div class="user-role">
              {props.user.role === "BIDAN"
                ? "Penanggung Jawab"
                : "Kader Lapangan"}
            </div>
          </div>
        </div>
        <div class="sidebar-footer-btns">
          <button
            type="button"
            class="btn btn-outline btn-sm"
            title="Keluar"
            aria-label="Keluar"
            onClick={props.onLogout}
          >
            <IconLogout />
            <span class="nav-label">Keluar</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
