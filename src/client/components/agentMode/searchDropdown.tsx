import { Show } from "solid-js";
import type { Accessor } from "solid-js";
import BabyAvatar from "@client/components/BabyAvatar";
import { ageLabel, childDisplayName, motherLabel } from "@client/lib/format";
import type {
  AgentActionDef,
  SearchItem,
} from "@client/components/agentMode/catalog";
import { SearchSparkIcon } from "@client/components/agentMode/icons";

interface SearchDropdownProps {
  question: Accessor<string>;
  searching: Accessor<boolean>;
  childResults: Accessor<any[]>;
  actionResults: Accessor<AgentActionDef[]>;
  items: Accessor<SearchItem[]>;
  activeIndex: Accessor<number>;
  dropdownRef: (el: HTMLDivElement) => void;
  onActiveChange: (index: number) => void;
  onSelectItem: (item: SearchItem) => void;
  onAskFallback: () => void;
}

export function SearchDropdown(props: SearchDropdownProps) {
  return (
    <div
      ref={props.dropdownRef}
      id="agent-search-list"
      class="agent-dropdown"
      role="listbox"
      aria-label="Hasil pencarian"
    >
      <Show
        when={props.items().length > 0}
        fallback={
          <div class="agent-dropdown-empty">
            <Show
              when={!props.searching()}
              fallback={`Mencari "${props.question().trim()}"…`}
            >
              <button
                type="button"
                class="agent-ask-fallback"
                onMouseDown={(e) => {
                  e.preventDefault();
                  void props.onAskFallback();
                }}
              >
                <span class="agent-result-icon agent-result-icon--action">
                  <SearchSparkIcon size={18} />
                </span>
                <span class="agent-result-text">
                  <span class="agent-result-title">
                    {`Tanya Melati: "${props.question().trim()}"`}
                  </span>
                  <span class="agent-result-sub">
                    Tidak ada balita/aksi yang cocok — tekan Enter untuk
                    bertanya
                  </span>
                </span>
              </button>
            </Show>
          </div>
        }
      >
        <Show when={props.childResults().length > 0}>
          <p class="agent-dropdown-label">Balita</p>
        </Show>
        {props.childResults().map((c, i) => {
          const idx = i;
          return (
            <button
              type="button"
              role="option"
              id={`agent-opt-${idx}`}
              data-agent-opt={idx}
              aria-selected={props.activeIndex() === idx}
              class="agent-result"
              classList={{ "is-active": props.activeIndex() === idx }}
              onMouseEnter={() => props.onActiveChange(idx)}
              onMouseDown={(e) => {
                e.preventDefault();
                props.onSelectItem({ kind: "child", child: c });
              }}
            >
              <span class="agent-result-icon agent-result-icon--child">
                <BabyAvatar child={c} size={36} />
              </span>
              <span class="agent-result-text">
                <span class="agent-result-title">{childDisplayName(c)}</span>
                <span class="agent-result-sub">
                  {motherLabel(c)}
                  {c?.date_of_birth ? ` · ${ageLabel(c.date_of_birth)}` : ""}
                  {c?.rt_rw ? ` · ${c.rt_rw}` : ""}
                </span>
              </span>
              <Show when={c?.needs_attention}>
                <span class="agent-result-badge">Perlu perhatian</span>
              </Show>
            </button>
          );
        })}
        <Show when={props.actionResults().length > 0}>
          <p class="agent-dropdown-label">Aksi</p>
        </Show>
        {props.actionResults().map((a, j) => {
          const idx = props.childResults().length + j;
          const Icon = a.icon;
          return (
            <button
              type="button"
              role="option"
              id={`agent-opt-${idx}`}
              data-agent-opt={idx}
              aria-selected={props.activeIndex() === idx}
              class="agent-result"
              classList={{ "is-active": props.activeIndex() === idx }}
              onMouseEnter={() => props.onActiveChange(idx)}
              onMouseDown={(e) => {
                e.preventDefault();
                props.onSelectItem({ kind: "action", action: a });
              }}
            >
              <span class="agent-result-icon agent-result-icon--action">
                <Icon />
              </span>
              <span class="agent-result-text">
                <span class="agent-result-title">{a.title}</span>
                <span class="agent-result-sub">{a.subtitle}</span>
              </span>
              <span class="agent-result-badge agent-result-badge--action">
                Aksi
              </span>
            </button>
          );
        })}
      </Show>
    </div>
  );
}
