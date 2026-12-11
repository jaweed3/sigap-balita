import { createEffect, createSignal, For, Show } from "solid-js";
import BabyAvatar from "../../components/BabyAvatar";
import { FlagIcon } from "../../components/Icons";
import mascotCook from "../../assets/mascot-cook.png"; // juru masak — Jelaskan/MPASI pada SAJI
import { ageLabel, childDisplayName, motherLabel, outcomeLabel, parseJson, taskStatusLabel, taskStatusTone } from "../../lib/format";
import type { OutcomeCode } from "../../../shared/types";
import KaderOutcomeForm from "./KaderOutcomeForm";
import { isDoneStatus } from "./outcomes";

interface KaderTaskDetailProps {
  task: any;
  busy: boolean;
  showOutcomeForm: boolean;
  outcome: OutcomeCode;
  notes: string;
  onBack: () => void;
  onStartVisit: () => void;
  onShowOutcomeForm: () => void;
  onOutcomeChange: (code: OutcomeCode) => void;
  onNotesChange: (notes: string) => void;
  onSaveOutcome: () => void;
  onSaveMotherPhone?: (phone: string) => void;
}

/** Panel detail satu tugas: brief keluarga, panduan SAJI, dan formulir hasil. */
export default function KaderTaskDetail(props: KaderTaskDetailProps) {
  const task = () => props.task;
  const [phoneInput, setPhoneInput] = createSignal("");
  createEffect(() => {
    setPhoneInput(props.task?.mother_phone ?? "");
  });
  return (
    <div class="panel">
      <button
        type="button"
        class="btn btn-outline btn-sm mobile-back"
        onClick={props.onBack}
      >
        ← Daftar
      </button>

      <div style={{ display: "flex", "justify-content": "space-between", "align-items": "flex-start", gap: "10px" }}>
        <div style={{ display: "flex", gap: "12px", "align-items": "center", "min-width": "0" }}>
          <BabyAvatar child={task()} size={60} />
          <div style={{ "min-width": "0" }}>
            <h2 style={{ margin: "0 0 4px" }}>{childDisplayName(task())}</h2>
            <div class="small muted">
              {motherLabel(task())} · {ageLabel(task().date_of_birth)} · {task().rt_rw} · KIA: {task().has_kia_book ? "Ada" : "Tidak ada"}
            </div>
          </div>
        </div>
        <span class={`chip chip-${taskStatusTone(task().status)}`}>{taskStatusLabel(task().status)}</span>
      </div>

      <Show when={props.onSaveMotherPhone}>
        <div style={{ "margin-top": "12px" }}>
          <div class="small muted">
            WA Ibu: {task().mother_phone ? <span class="num">62•••{String(task().mother_phone).slice(-4)}</span> : "belum ada nomor — tanyakan ke ibu saat kunjungan"}
          </div>
          <div class="postpone-row" style={{ "margin-top": "6px" }}>
            <input
              type="tel"
              placeholder="08xxxxxxxxxx"
              value={phoneInput()}
              onInput={(e) => setPhoneInput(e.currentTarget.value)}
            />
            <button
              type="button"
              class="btn btn-outline btn-sm"
              disabled={props.busy || !phoneInput().trim()}
              onClick={() => props.onSaveMotherPhone?.(phoneInput().trim())}
            >
              Simpan Nomor
            </button>
          </div>
        </div>
      </Show>

      <ul style={{ margin: "12px 0", "padding-left": "20px", color: "var(--ink-soft)" }}>
        <For each={parseJson(task().reason_flags)}>
          {(f: any) => (
            <li style={{ display: "flex", gap: "8px", "align-items": "flex-start", "margin-bottom": "5px" }}>
              <FlagIcon code={f.code} size={16} />
              <span>{f.detail}</span>
            </li>
          )}
        </For>
      </ul>

      <div class="saji-strip">
        <img src={mascotCook} alt="Maskot juru masak — Jelaskan MPASI saat kunjungan" class="saji-mascot" width="56" height="56" />
        <span class="saji-tag"><b>S</b>alam</span>
        <span class="saji-tag"><b>A</b>jak bicara</span>
        <span class="saji-tag"><b>J</b>elaskan</span>
        <span class="saji-tag"><b>I</b>ngatkan KIA</span>
      </div>

      <Show when={task().status === "ASSIGNED" && !props.showOutcomeForm}>
        <button class="btn btn-lg" disabled={props.busy} onClick={props.onStartVisit}>
          {props.busy ? "Memulai…" : "Mulai Kunjungan"}
        </button>
        <button
          type="button"
          class="btn btn-outline btn-sm"
          style={{ width: "100%", "margin-top": "10px" }}
          onClick={props.onShowOutcomeForm}
        >
          Langsung catat hasil
        </button>
      </Show>

      <Show when={task().status === "IN_PROGRESS" || (task().status === "ASSIGNED" && props.showOutcomeForm)}>
        <KaderOutcomeForm
          busy={props.busy}
          outcome={props.outcome}
          notes={props.notes}
          onOutcomeChange={props.onOutcomeChange}
          onNotesChange={props.onNotesChange}
          onSave={props.onSaveOutcome}
        />
      </Show>

      <Show when={isDoneStatus(task().status)}>
        <div style={{ "margin-top": "12px", border: "1px solid var(--line)", "border-radius": "12px", padding: "12px 14px", background: "var(--surface-alt)" }}>
          <div>
            <Show when={task().outcome_code}>
              <div>{outcomeLabel(task().outcome_code)}</div>
            </Show>
            <Show when={task().outcome_notes_saved}>
              <div class="small muted">{task().outcome_notes_saved}</div>
            </Show>
          </div>
        </div>
      </Show>
    </div>
  );
}
