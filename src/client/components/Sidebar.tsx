import { For, Show, type JSX } from "solid-js";
import type { PublicUser } from "../../shared/types";
import { IconChevron, IconLogout } from "./Icons";
import mascotHello from "../assets/mascot-hello.webp";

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
    props.user.role === "BIDAN"
      ? "Bidan"
      : props.user.display_name.replace(" (sintetis)", "");

  const initials = () =>
    displayName()
      .split(" ")
      .slice(0, 2)
      .map((w) => w[0])
      .join("")
      .toUpperCase();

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
          <Show when={!props.collapsed}>
            <div class="brand-copy">
              <div class="brand-title">SigapBalita</div>
              <div class="brand-sub">Posyandu Melati</div>
            </div>
          </Show>
          <Show when={props.onToggleCollapse}>
            <button
              type="button"
              class="collapse-btn"
              title={props.collapsed ? "Perluas sidebar" : "Kecilkan sidebar"}
              aria-label={
                props.collapsed ? "Perluas sidebar" : "Kecilkan sidebar"
              }
              onClick={() => props.onToggleCollapse?.()}
            >
              <IconChevron right={props.collapsed} />
            </button>
          </Show>
        </div>

        <Show when={!props.collapsed}>
          <div class="sidebar-section-label">Menu</div>
        </Show>
        <nav class="sidebar-nav" aria-label="Navigasi utama">
          <For each={props.items}>
            {(item, i) => (
              <>
                <Show
                  when={
                    !props.collapsed &&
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
                  class={`nav-item ${props.activeId === item.id ? "active" : ""}`}
                  onClick={() => props.onSelect(item.id)}
                >
                  <span class="nav-item-label">
                    <Show when={item.icon}>{item.icon}</Show>
                    <Show when={!props.collapsed}>
                      <span>{item.label}</span>
                    </Show>
                  </span>
                  <Show
                    when={
                      !props.collapsed &&
                      item.badge !== undefined &&
                      item.badge > 0
                    }
                  >
                    <span class={`nav-badge num ${item.warn ? "warn" : ""}`}>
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
          <Show when={!props.collapsed}>
            <div>
              <div class="user-name">{displayName()}</div>
              <div class="user-role">
                {props.user.role === "BIDAN"
                  ? "Penanggung Jawab"
                  : "Kader Lapangan"}
              </div>
            </div>
          </Show>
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
            <Show when={!props.collapsed}>
              <span>Keluar</span>
            </Show>
          </button>
        </div>
      </div>
    </aside>
  );
}
