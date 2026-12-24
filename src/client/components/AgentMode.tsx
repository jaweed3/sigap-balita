import { onCleanup, onMount, Show, type JSX } from "solid-js";
import { useModalFocus } from "@client/components/Modal";
import type { Role } from "@shared/types";
import { CloseIcon, SearchSparkIcon } from "@client/components/agentMode/icons";
import { AgentHero } from "@client/components/agentMode/hero";
import { AgentComposer } from "@client/components/agentMode/composer";
import { SearchDropdown } from "@client/components/agentMode/searchDropdown";
import { ChildPopup } from "@client/components/agentMode/childPopup";
import { AskThread } from "@client/components/agentMode/askTurn";
import { StepGraph } from "@client/components/agentMode/stepGraph";
import { createReveal } from "@client/components/agentMode/useReveal";
import { createAgentSearch } from "@client/components/agentMode/useAgentSearch";
import { createAskSession } from "@client/components/agentMode/useAskSession";
import { createKaderOutcome } from "@client/components/agentMode/useKaderOutcome";
import AgentStatusStrip from "@client/components/agentMode/agentStatus";

/**
 * Mode Agen — mode kedua di samping dashboard normal.
 *
 * Tombol lingkaran di pojok kanan bawah membuka dashboard agen dengan
 * transisi circular-reveal yang berpusat tepat di posisi tombol
 * (corner origin). Tampilannya mengikuti frame "profile" FigCraft.
 *
 * Isinya sekarang search engine: ketik di "Tanya ke Melati" →
 * dropdown realtime berisi balita (ikon avatar anak) dan aksi
 * (ikon sesuai aksi). Panah ↑/↓ + Enter atau mouse untuk memilih.
 * Balita terpilih membuka popup biodata + aksi tersering anak itu;
 * aksi terpilih langsung membuka service terkait di dashboard normal.
 * Pertanyaan bebas dijawab /agent/ask dengan graph langkah Melati
 * (StepGraph: mencari → tool → menyusun → hasil) + efek suara sfx.
 */

/**
 * Kulit dialog mode agen: trap/inert/return-focus dari Modal bersama.
 * Escape tetap hierarki AgentMode (popup > dropdown > keluar), dan fokus
 * awal ke input pencarian diatur reveal, jadi hook tidak merebutnya.
 */
function AgentDialog(props: {
  revealed: boolean;
  clipPath: string;
  onClose: () => void;
  children: JSX.Element;
}) {
  let el: HTMLDivElement | undefined;
  useModalFocus(() => el, props.onClose, {
    escape: false,
    initialFocus: "none",
  });
  return (
    <div
      ref={el}
      class="agent-mode"
      classList={{ revealed: props.revealed }}
      style={{ "clip-path": props.clipPath }}
      role="dialog"
      aria-modal="true"
      aria-label="Mode Agen"
      tabIndex={-1}
    >
      {props.children}
    </div>
  );
}

export default function AgentMode(props: { userName: string; role: Role }) {
  const reveal = createReveal({
    focusInput: () => search.focusInput(),
    onReset: () => {
      search.reset();
      ask.reset();
    },
  });
  const search = createAgentSearch({
    role: () => props.role,
    goToHash: reveal.goToHash,
    onSearchPick: () => ask.reset(),
  });
  const ask = createAskSession({
    onAskStart: () => search.clearForAsk(),
  });
  const kader = createKaderOutcome(() => search.selectedChild()?.id ?? null);

  /** Enter / tombol send: pilih hasil aktif, atau bertanya bila tak ada hasil. */
  function submitSearch() {
    const list = search.items();
    if (search.dropdownOpen() && list.length > 0) {
      search.selectItem(list[Math.min(search.activeIndex(), list.length - 1)]);
    } else if (search.question().trim()) {
      void ask.askMelati(search.question());
    }
  }

  function onInputKeyDown(e: KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!search.dropdownOpen()) search.setDropdownOpen(true);
      search.moveActive(1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (!search.dropdownOpen()) search.setDropdownOpen(true);
      search.moveActive(-1);
    } else if (e.key === "Enter") {
      const canAct =
        (search.dropdownOpen() && search.items().length > 0) ||
        search.question().trim() !== "";
      if (canAct) {
        e.preventDefault();
        submitSearch();
      }
    }
  }

  onMount(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || !reveal.mounted()) return;
      // Hierarki Escape: popup balita → dropdown → keluar mode.
      if (search.selectedChild()) search.setSelectedChild(null);
      else if (search.dropdownOpen()) search.setDropdownOpen(false);
      else reveal.close();
    };
    document.addEventListener("keydown", onKeyDown);
    onCleanup(() => document.removeEventListener("keydown", onKeyDown));
  });

  // Layout compact (search bar naik ke atas) aktif selama ada hasil
  // yang sedang ditampilkan — kartu tanya-jawab ATAU popup balita.
  const compact = () =>
    ask.turns().length > 0 || search.selectedChild() !== null;

  return (
    <>
      <button
        ref={reveal.setFabRef}
        type="button"
        class="agent-fab"
        classList={{ "is-hidden": reveal.mounted() }}
        disabled={reveal.mounted()}
        tabIndex={reveal.mounted() ? -1 : undefined}
        aria-label="Mode Agen"
        aria-expanded={reveal.mounted()}
        title="Mode Agen"
        onClick={reveal.open}
      >
        <SearchSparkIcon size={26} />
      </button>

      <Show when={reveal.mounted()}>
        <AgentDialog
          revealed={reveal.revealed()}
          clipPath={reveal.clipPath()}
          onClose={reveal.close}
        >
          <button
            type="button"
            class="agent-mode-close"
            onClick={reveal.close}
            aria-label="Kembali ke dashboard"
            title="Kembali ke dashboard"
          >
            <CloseIcon />
          </button>

          <main class="agent-mode-main" classList={{ "is-compact": compact() }}>
            <AgentStatusStrip role={props.role} />
            <AgentHero compact={compact} userName={props.userName} />

            <div class="agent-ask-wrap">
              <AgentComposer
                question={search.question}
                showDropdown={search.showDropdown}
                itemsCount={search.itemsCount}
                activeIndex={search.activeIndex}
                inputRef={search.inputRef}
                onInput={search.onSearchInput}
                onKeyDown={onInputKeyDown}
                onSubmit={submitSearch}
                onCloseDropdown={() => search.setDropdownOpen(false)}
                onFocusInput={() => {
                  if (search.question().trim()) search.setDropdownOpen(true);
                }}
              />

              <Show when={search.showDropdown()}>
                <SearchDropdown
                  question={search.question}
                  searching={search.searching}
                  childResults={search.childResults}
                  actionResults={search.actionResults}
                  items={search.items}
                  activeIndex={search.activeIndex}
                  dropdownRef={search.dropdownRef}
                  onActiveChange={search.setActiveIndex}
                  onSelectItem={search.selectItem}
                  onAskFallback={() => void ask.askMelati(search.question())}
                />
              </Show>
            </div>

            {/* keyed: Show non-keyed me-cache render pertama — popup akan
                membeku di anak pertama. Dengan keyed, children menerima
                NILAI langsung (bukan accessor) dan dibangun ulang tiap
                popupChild berganti anak. */}
            <Show when={search.popupChild()} keyed>
              {(c) => {
                const child = c;
                return (
                  <ChildPopup
                    child={child}
                    role={props.role}
                    onClose={() => {
                      search.setSelectedChild(null);
                      search.focusInput();
                    }}
                    onGoToHash={reveal.goToHash}
                    amTaskStatus={kader.amTaskStatus}
                    amBusy={kader.amBusy}
                    amShowForm={kader.amShowForm}
                    amOutcome={kader.amOutcome}
                    amNotes={kader.amNotes}
                    amAbsence={kader.amAbsence}
                    amPromised={kader.amPromised}
                    amDanger={kader.amDanger}
                    amFeedback={kader.amFeedback}
                    onOpenForm={() => kader.setAmShowForm(true)}
                    onOutcomeChange={kader.handleOutcomeChange}
                    onNotesChange={kader.setAmNotes}
                    onAbsenceReasonChange={kader.setAmAbsence}
                    onPromisedDateChange={kader.setAmPromised}
                    onStartVisit={kader.startAmVisit}
                    onSaveOutcome={kader.saveAmOutcome}
                  />
                );
              }}
            </Show>

            <Show when={ask.phase() > 0}>
              <StepGraph
                phase={ask.phase}
                sources={ask.sources}
                resultTitle={ask.resultTitle}
              />
            </Show>

            <AskThread turns={ask.turns} onPickChild={search.pickChild} />
          </main>
        </AgentDialog>
      </Show>
    </>
  );
}
