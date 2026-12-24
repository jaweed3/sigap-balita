import type { Accessor } from "solid-js";
import { SendIcon } from "@client/components/agentMode/icons";

interface AgentComposerProps {
  question: Accessor<string>;
  showDropdown: Accessor<boolean>;
  itemsCount: Accessor<number>;
  activeIndex: Accessor<number>;
  inputRef: (el: HTMLInputElement) => void;
  onInput: (value: string) => void;
  onKeyDown: (e: KeyboardEvent) => void;
  onSubmit: () => void;
  onCloseDropdown: () => void;
  onFocusInput: () => void;
}

export function AgentComposer(props: AgentComposerProps) {
  return (
    <form
      class="agent-ask-row"
      onSubmit={(e) => {
        e.preventDefault();
        // Tombol send = Enter: pilih hasil aktif, atau bertanya.
        props.onSubmit();
      }}
      onBlur={(e) => {
        const next = e.relatedTarget as Node | null;
        if (!next || !e.currentTarget.contains(next)) {
          props.onCloseDropdown();
        }
      }}
    >
      <label class="agent-ask-field">
        <span class="sr-only">Tanya ke Melati</span>
        <input
          ref={props.inputRef}
          type="text"
          role="combobox"
          aria-label="Tanya ke Melati"
          aria-expanded={props.showDropdown()}
          aria-controls="agent-search-list"
          aria-activedescendant={
            props.showDropdown() && props.itemsCount() > 0
              ? `agent-opt-${props.activeIndex()}`
              : undefined
          }
          autocomplete="off"
          class="agent-mode-input"
          placeholder="Tanya ke Melati"
          value={props.question()}
          onInput={(e) => props.onInput(e.currentTarget.value)}
          onKeyDown={props.onKeyDown}
          onFocus={() => {
            props.onFocusInput();
          }}
        />
      </label>
      <button
        type="submit"
        class="agent-ask-send"
        disabled={!props.question().trim()}
        aria-label="Kirim pertanyaan"
        title="Kirim pertanyaan"
      >
        <SendIcon />
      </button>
    </form>
  );
}
