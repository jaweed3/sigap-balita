import { createSignal, For, Show } from "solid-js";
import {
  ABSENCE_REASON_CODES,
  ABSENCE_REASON_LABELS,
  OUTCOME_LABELS,
  type AbsenceReasonCode,
  type OutcomeCode,
} from "@shared/types";
import {
  outcomeAsksAbsenceReason,
  outcomeAsksPromisedDate,
  outcomeRequiresNotes,
} from "@shared/kaderSummary";
import {
  MET_OUTCOMES,
  OTHER_OUTCOMES,
} from "@client/features/kader/task-detail/outcomes";
import FieldError, {
  FieldHelper,
  RequiredMark,
} from "@client/components/FieldError";
import { describedBy } from "@client/lib/formValidation";
import { localTodayIso } from "@client/lib/format";
import { parseWeightKg } from "@client/lib/weight";

interface KaderOutcomeFormProps {
  busy: boolean;
  outcome: OutcomeCode;
  notes: string;
  absenceReason?: AbsenceReasonCode | "";
  promisedDate?: string;
  /** Langkah konfirmasi kedua khusus tanda bahaya (true setelah kader menekan konfirmasi pertama). */
  dangerConfirmed?: boolean;
  onOutcomeChange: (code: OutcomeCode) => void;
  onNotesChange: (notes: string) => void;
  onAbsenceReasonChange?: (code: AbsenceReasonCode | "") => void;
  onPromisedDateChange?: (date: string) => void;
  /** weightKg: berat terstruktur (kg) bila kader menimbang; dikirim sebagai weight_kg, bukan teks catatan. */
  onSave: (weightKg?: number) => void;
}

function OutcomeButton(props: {
  code: OutcomeCode;
  selected: boolean;
  onSelect: (code: OutcomeCode) => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={props.selected}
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
  const [weightInput, setWeightInput] = createSignal("");
  const weight = () => parseWeightKg(weightInput());
  const showWeight = () => MET_OUTCOMES.includes(props.outcome);
  const weightInvalid = () => showWeight() && weight().error !== "";
  function save() {
    const kg = showWeight() ? weight().kg : null;
    props.onSave(kg === null ? undefined : kg);
  }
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

      <Show when={outcomeAsksAbsenceReason(props.outcome)}>
        <div class="field" style={{ "margin-top": "14px" }}>
          <label for="outcome-absence-reason">
            Alasan ibu tidak datang bulan ini
          </label>
          <select
            id="outcome-absence-reason"
            value={props.absenceReason ?? ""}
            onChange={(e) =>
              props.onAbsenceReasonChange?.(
                e.currentTarget.value as AbsenceReasonCode | "",
              )
            }
          >
            <option value="">Pilih alasan… (boleh dilewati)</option>
            <For each={ABSENCE_REASON_CODES}>
              {(code) => (
                <option value={code}>{ABSENCE_REASON_LABELS[code]}</option>
              )}
            </For>
          </select>
          <div class="small muted">
            Dicatat agregat untuk bidan memperbaiki layanan — bukan menyalahkan
            ibu.
          </div>
        </div>
      </Show>

      <Show when={outcomeAsksPromisedDate(props.outcome)}>
        <div class="field" style={{ "margin-top": "10px" }}>
          <label for="outcome-promised-date">
            Tanggal janji (datang / kunjungan ulang)
          </label>
          <input
            id="outcome-promised-date"
            type="date"
            value={props.promisedDate ?? ""}
            min={localTodayIso()}
            onInput={(e) => props.onPromisedDateChange?.(e.currentTarget.value)}
          />
          <div class="small muted">
            Isi bila ibu sudah menyepakati tanggalnya.
          </div>
        </div>
      </Show>

      <Show when={showWeight()}>
        <div class="field" style={{ "margin-top": "14px" }}>
          <label for="outcome-weight">
            Berat badan anak (kg, bila ditimbang)
          </label>
          <input
            id="outcome-weight"
            type="text"
            inputmode="decimal"
            placeholder="Contoh: 8,5"
            value={weightInput()}
            aria-invalid={weightInvalid() ? "true" : undefined}
            aria-describedby={describedBy(
              "outcome-weight",
              weight().error || undefined,
              true,
            )}
            onInput={(e) => setWeightInput(e.currentTarget.value)}
          />
          <FieldHelper id="outcome-weight">
            Boleh dikosongkan bila tidak ditimbang. Tercatat untuk bidan dan
            pemantauan SKDN.
          </FieldHelper>
          <FieldError id="outcome-weight" error={weight().error || undefined} />
        </div>
      </Show>

      <div class="field" style={{ "margin-top": "14px" }}>
        <label for="outcome-notes">
          Catatan
          <Show when={needsNote()}>
            <RequiredMark />
          </Show>
          <Show when={!needsNote()}> (opsional)</Show>
        </label>
        <textarea
          id="outcome-notes"
          required={needsNote()}
          aria-invalid={noteMissing() ? "true" : undefined}
          aria-describedby={describedBy(
            "outcome-notes",
            noteMissing() ? "Catatan wajib untuk hasil ini." : undefined,
          )}
          placeholder={
            needsNote()
              ? "Catatan wajib untuk hasil ini — jelaskan singkat untuk bidan…"
              : "Catatan singkat (opsional)…"
          }
          value={props.notes}
          onInput={(e) => props.onNotesChange(e.currentTarget.value)}
        />
        <FieldError
          id="outcome-notes"
          error={noteMissing() ? "Catatan wajib untuk hasil ini." : undefined}
        />
        <Show when={needsNote() && !noteMissing()}>
          <div class="small muted" style={{ "margin-top": "4px" }}>
            Catatan tercatat, bidan akan membacanya.
          </div>
        </Show>
      </div>

      <Show when={isDanger()}>
        <div
          class="alert alert-err"
          role="alert"
          style={{ "margin-top": "12px" }}
        >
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
            type="button"
            class="btn btn-lg"
            classList={{ "btn-danger": isDanger() }}
            disabled={props.busy || noteMissing() || weightInvalid()}
            onClick={save}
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
          type="button"
          class="btn btn-lg btn-danger"
          disabled={props.busy || noteMissing() || weightInvalid()}
          onClick={save}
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
