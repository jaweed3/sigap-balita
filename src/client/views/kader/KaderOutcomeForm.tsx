import { For, Show } from "solid-js";
import { OUTCOME_LABELS, type OutcomeCode } from "../../../shared/types";
import { outcomeRequiresNotes } from "../../../shared/kaderSummary";
import { MET_OUTCOMES, OTHER_OUTCOMES } from "./outcomes";

interface KaderOutcomeFormProps {
  busy: boolean;
  outcome: OutcomeCode;
  notes: string;
  /** Langkah konfirmasi kedua khusus tanda bahaya (true setelah kader menekan konfirmasi pertama). */
  dangerConfirmed?: boolean;
  onOutcomeChange: (code: OutcomeCode) => void;
  onNotesChange: (notes: string) => void;
  onSave: () => void;
}

function OutcomeButton(props: {
  code: OutcomeCode;
  selected: boolean;
  onSelect: (code: OutcomeCode) => void;
}) {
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

function OutcomeGroup(props: {
  label: string;
  codes: OutcomeCode[];
  outcome: OutcomeCode;
  onOutcomeChange: (code: OutcomeCode) => void;
}) {
  return (
    <>
      <div class="outcome-group-label">{props.label}</div>
      <div class="outcome-grid">
        <For each={props.codes}>
          {(code) => (
            <OutcomeButton
              code={code}
              selected={props.outcome === code}
              onSelect={props.onOutcomeChange}
            />
          )}
        </For>
      </div>
    </>
  );
}

/** Formulir hasil kunjungan: pilihan outcome + catatan (wajib untuk hasil tertentu). */
export default function KaderOutcomeForm(props: KaderOutcomeFormProps) {
  const needsNote = () => outcomeRequiresNotes(props.outcome);
  const isDanger = () => props.outcome === "DANGER_SIGN";
  const noteMissing = () => needsNote() && !props.notes.trim();
  return (
    <div
      style={{ "border-top": "1px solid var(--line)", "padding-top": "12px" }}
    >
      <OutcomeGroup
        label="Ditemui"
        codes={MET_OUTCOMES}
        outcome={props.outcome}
        onOutcomeChange={props.onOutcomeChange}
      />
      <OutcomeGroup
        label="Belum Berhasil"
        codes={OTHER_OUTCOMES}
        outcome={props.outcome}
        onOutcomeChange={props.onOutcomeChange}
      />

      <div class="field" style={{ "margin-top": "14px" }}>
        <textarea
          placeholder={
            needsNote()
              ? "Catatan wajib untuk hasil ini — jelaskan singkat untuk bidan…"
              : "Catatan singkat (opsional)…"
          }
          value={props.notes}
          onInput={(e) => props.onNotesChange(e.currentTarget.value)}
        />
        <Show when={needsNote()}>
          <div class="small muted" style={{ "margin-top": "4px" }}>
            {noteMissing()
              ? "Catatan belum diisi — wajib untuk hasil ini."
              : "Catatan tercatat, bidan akan membacanya."}
          </div>
        </Show>
      </div>

      <Show when={isDanger()}>
        <div class="alert alert-err" style={{ "margin-top": "12px" }}>
          <span>
            Tanda bahaya <b>tidak dinilai kader</b>. Laporanmu dieskalasikan ke
            bidan hari itu juga sebagai kandidat rujukan — bidan yang
            memutuskan. Pastikan ibu diarahkan ke fasilitas kesehatan terdekat
            bila kondisi anak memburuk.
          </span>
        </div>
      </Show>

      <Show
        when={isDanger() && !props.dangerConfirmed}
        fallback={
          <button
            class="btn btn-lg"
            classList={{ "btn-danger": isDanger() }}
            disabled={props.busy || noteMissing()}
            onClick={props.onSave}
          >
            {props.busy
              ? "Menyimpan…"
              : isDanger()
                ? "Ya, eskalasikan ke bidan"
                : "Simpan Hasil"}
          </button>
        }
      >
        <button
          class="btn btn-lg btn-danger"
          disabled={props.busy || noteMissing()}
          onClick={props.onSave}
        >
          {props.busy
            ? "Sebentar…"
            : "Periksa lagi: laporkan tanda bahaya ke bidan"}
        </button>
        <div class="small muted" style={{ "margin-top": "6px" }}>
          Tekan sekali lagi tombol sesudahnya untuk memastikan — ini membuka
          kandidat rujukan.
        </div>
      </Show>
    </div>
  );
}
