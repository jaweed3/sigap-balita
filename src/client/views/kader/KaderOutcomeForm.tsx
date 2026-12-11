import { For } from "solid-js";
import { OUTCOME_LABELS, type OutcomeCode } from "../../../shared/types";
import { MET_OUTCOMES, OTHER_OUTCOMES } from "./outcomes";

interface KaderOutcomeFormProps {
  busy: boolean;
  outcome: OutcomeCode;
  notes: string;
  onOutcomeChange: (code: OutcomeCode) => void;
  onNotesChange: (notes: string) => void;
  onSave: () => void;
}

function OutcomeButton(props: { code: OutcomeCode; selected: boolean; onSelect: (code: OutcomeCode) => void }) {
  return (
    <button
      type="button"
      class={`outcome-btn ${props.selected ? "selected" : ""} ${props.code === "DANGER_SIGN" ? "danger" : ""}`}
      onClick={() => props.onSelect(props.code)}
    >
      <span class="radio-dot" />
      <span>{OUTCOME_LABELS[props.code]}</span>
    </button>
  );
}

function OutcomeGroup(props: { label: string; codes: OutcomeCode[]; outcome: OutcomeCode; onOutcomeChange: (code: OutcomeCode) => void }) {
  return (
    <>
      <div class="outcome-group-label">{props.label}</div>
      <div class="outcome-grid">
        <For each={props.codes}>
          {(code) => (
            <OutcomeButton code={code} selected={props.outcome === code} onSelect={props.onOutcomeChange} />
          )}
        </For>
      </div>
    </>
  );
}

/** Formulir hasil kunjungan: pilihan outcome + catatan opsional. */
export default function KaderOutcomeForm(props: KaderOutcomeFormProps) {
  return (
    <div style={{ "border-top": "1px solid var(--line)", "padding-top": "12px" }}>
      <OutcomeGroup label="Ditemui" codes={MET_OUTCOMES} outcome={props.outcome} onOutcomeChange={props.onOutcomeChange} />
      <OutcomeGroup label="Belum Berhasil" codes={OTHER_OUTCOMES} outcome={props.outcome} onOutcomeChange={props.onOutcomeChange} />

      <div class="field" style={{ "margin-top": "14px" }}>
        <textarea
          placeholder="Catatan singkat (opsional)…"
          value={props.notes}
          onInput={(e) => props.onNotesChange(e.currentTarget.value)}
        />
      </div>

      <button class="btn btn-lg" disabled={props.busy} onClick={props.onSave}>
        {props.busy ? "Menyimpan…" : "Simpan Hasil"}
      </button>
    </div>
  );
}
