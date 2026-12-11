import { createEffect, createSignal, For, Show } from "solid-js";
import BabyAvatar from "../../components/BabyAvatar";
import { FlagIcon } from "../../components/Icons";
import WeightChart from "../../components/WeightChart";
import VaccineChip from "../../components/VaccineChip";
import ReferralStepper from "../../components/ReferralStepper";
import mascotCook from "../../assets/mascot-cook.webp"; // juru masak — Jelaskan/MPASI pada SAJI
import {
  ageLabel,
  childDisplayName,
  fmtDateOnly,
  motherLabel,
  outcomeLabel,
  parseJson,
  taskStatusLabel,
  taskStatusTone,
} from "../../lib/format";
import { taskContextLine } from "../../../shared/agentContext";
import { canStartKaderTask } from "../../../shared/kaderSummary";
import { PARENT_REPLY_LABELS, type OutcomeCode } from "../../../shared/types";
import KaderOutcomeForm from "./KaderOutcomeForm";
import { isDoneStatus } from "./outcomes";

interface KaderTaskDetailProps {
  task: any;
  brief?: any | null;
  busy: boolean;
  loadingBrief?: boolean;
  showOutcomeForm: boolean;
  outcome: OutcomeCode;
  notes: string;
  dangerConfirmed?: boolean;
  onBack: () => void;
  onStartVisit: () => void;
  onShowOutcomeForm: () => void;
  onOutcomeChange: (code: OutcomeCode) => void;
  onNotesChange: (notes: string) => void;
  onSaveOutcome: () => void;
  onSaveMotherPhone?: (phone: string) => void;
  onSendParentMessage?: (kind: "reminder" | "followup") => void;
}

const SAJI_ITEMS = [
  { key: "salam", letter: "S", label: "Salam" },
  { key: "ajak", letter: "A", label: "Ajak bicara" },
  { key: "jelaskan", letter: "J", label: "Jelaskan" },
  { key: "ingatkan", letter: "I", label: "Ingatkan KIA" },
] as const;

function fmtWhen(v: unknown): string {
  if (!v) return "";
  const s = String(v).replace("T", " ").slice(0, 16);
  return s;
}

/** Panel detail satu tugas: brief keluarga, riwayat singkat, balasan ibu, SAJI, formulir hasil. */
export default function KaderTaskDetail(props: KaderTaskDetailProps) {
  const task = () => props.task;
  const brief = () => props.brief ?? null;
  const [phoneInput, setPhoneInput] = createSignal("");
  const [sajiDone, setSajiDone] = createSignal<Record<string, boolean>>({});

  createEffect(() => {
    setPhoneInput(props.task?.mother_phone ?? "");
  });
  // Checklist SAJI mulai bersih untuk setiap tugas yang dibuka.
  createEffect(() => {
    void props.task?.id;
    setSajiDone({});
  });

  const flags = () => parseJson(task().reason_flags) ?? [];
  const canStart = () => canStartKaderTask(task().status);
  const showForm = () =>
    task().status === "IN_PROGRESS" || (canStart() && props.showOutcomeForm);
  const outcomes = () => brief()?.outcomes ?? [];
  const previousOtherTaskOutcomes = () =>
    (brief()?.previous_outcomes ?? []).filter(
      (o: { task_id: string }) => o.task_id !== task().id,
    );
  const measurements = () => brief()?.measurements ?? [];
  const immunizations = () => brief()?.immunizations ?? [];
  const messages = () => brief()?.messages ?? [];
  const replyLabel = () =>
    task().reply_code
      ? `${PARENT_REPLY_LABELS[task().reply_code] ?? task().reply_code}${task().reply_at ? ` · ${fmtWhen(task().reply_at)}` : ""}`
      : "";
  const isRescheduled = () => task().status === "RESCHEDULED";

  return (
    <div class="panel">
      <button
        type="button"
        class="btn btn-outline btn-sm mobile-back"
        onClick={props.onBack}
      >
        ← Daftar
      </button>

      <div
        style={{
          display: "flex",
          "justify-content": "space-between",
          "align-items": "flex-start",
          gap: "10px",
        }}
      >
        <div
          style={{
            display: "flex",
            gap: "12px",
            "align-items": "center",
            "min-width": "0",
          }}
        >
          <BabyAvatar child={task()} size={60} />
          <div style={{ "min-width": "0" }}>
            <h2 style={{ margin: "0 0 4px" }}>{childDisplayName(task())}</h2>
            <div class="small muted">
              {motherLabel(task())} · {ageLabel(task().date_of_birth)} ·{" "}
              {task().rt_rw}
              {task().dasawisma ? <> · {task().dasawisma}</> : null} · KIA:{" "}
              {task().has_kia_book ? "Ada" : "Tidak ada"}
            </div>
          </div>
        </div>
        <span class={`chip chip-${taskStatusTone(task().status)}`}>
          {taskStatusLabel(task().status)}
        </span>
      </div>

      <Show when={props.onSaveMotherPhone}>
        <div style={{ "margin-top": "12px" }}>
          <div class="small muted">
            WA Ibu:{" "}
            {task().mother_phone ? (
              <span class="num">
                62•••{String(task().mother_phone).slice(-4)}
              </span>
            ) : (
              "belum ada nomor — tanyakan ke ibu saat kunjungan"
            )}
            <Show when={replyLabel()}>
              <>
                {" "}
                ·{" "}
                <span
                  style={{
                    color:
                      task().reply_code === "DANGER_SIGN"
                        ? "var(--rose)"
                        : "var(--emerald-deep)",
                    "font-weight": 600,
                  }}
                >
                  Balasan WA: {replyLabel()}
                </span>
              </>
            </Show>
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

      <section class="kader-detail-section">
        <h3>Kenapa dikunjungi</h3>
        <div class="small" style={{ color: "var(--ink-soft)" }}>
          {taskContextLine(flags(), task().priority_score ?? 0)}
        </div>
        <ul
          style={{
            margin: "8px 0 0",
            "padding-left": "20px",
            color: "var(--ink-soft)",
          }}
        >
          <For each={flags()}>
            {(f: any) => (
              <li
                style={{
                  display: "flex",
                  gap: "8px",
                  "align-items": "flex-start",
                  "margin-bottom": "5px",
                }}
              >
                <FlagIcon code={f.code} size={16} />
                <span>{f.detail}</span>
              </li>
            )}
          </For>
        </ul>
      </section>

      <Show
        when={task().health_history || task().allergies || task().blood_type}
      >
        <section class="kader-detail-section">
          <h3>Kesehatan anak (tercatat)</h3>
          <Show when={task().health_history}>
            <div class="small" style={{ "margin-bottom": "4px" }}>
              <span class="muted">Riwayat penyakit: </span>
              {task().health_history}
            </div>
          </Show>
          <Show when={task().allergies}>
            <div class="small" style={{ "margin-bottom": "4px" }}>
              <span class="muted">Alergi: </span>
              {task().allergies}
            </div>
          </Show>
          <Show when={task().blood_type}>
            <div class="small">
              <span class="muted">Golongan darah: </span>
              {task().blood_type}
            </div>
          </Show>
        </section>
      </Show>

      <Show when={brief() || props.loadingBrief}>
        <section class="kader-detail-section">
          <h3>Riwayat singkat anak</h3>
          <Show
            when={props.loadingBrief && !brief()}
            fallback={
              <>
                <Show
                  when={measurements().length > 0}
                  fallback={
                    <div class="small muted">
                      Belum ada catatan penimbangan untuk anak ini.
                    </div>
                  }
                >
                  <WeightChart measurements={measurements()} />
                  <div class="small muted">
                    Penanda BGM/berat tidak naik berasal dari pencatatan sumber
                    — diverifikasi bidan, bukan label baru.
                  </div>
                </Show>
                <Show when={immunizations().length > 0}>
                  <div style={{ "margin-top": "10px" }}>
                    <div class="small muted" style={{ "margin-bottom": "6px" }}>
                      Imunisasi: {brief()?.immunization_counts?.given ?? 0}{" "}
                      sudah · {brief()?.immunization_counts?.due ?? 0} terjadwal
                      · {brief()?.immunization_counts?.missed ?? 0} terlewat
                    </div>
                    <div class="trace-facts">
                      <For each={immunizations()}>
                        {(im: any) => <VaccineChip imm={im} />}
                      </For>
                    </div>
                  </div>
                </Show>
                <Show when={previousOtherTaskOutcomes().length > 0}>
                  <div class="small muted" style={{ "margin-top": "10px" }}>
                    Hasil kunjungan sebelumnya:
                    <For each={previousOtherTaskOutcomes()}>
                      {(o: any) => (
                        <div>
                          · {outcomeLabel(o.outcome_code)} (
                          {fmtDateOnly(o.reported_at)}) — periode{" "}
                          {o.period_label}
                        </div>
                      )}
                    </For>
                  </div>
                </Show>
              </>
            }
          >
            <div class="small muted">Memuat riwayat…</div>
          </Show>
        </section>
      </Show>

      <section class="kader-detail-section">
        <h3>
          <img
            src={mascotCook}
            alt=""
            class="saji-mascot"
            width="28"
            height="28"
            style={{ "vertical-align": "middle" }}
          />{" "}
          Panduan SAJI
        </h3>
        <div class="saji-strip kader-saji-checks">
          <For each={SAJI_ITEMS}>
            {(item) => (
              <button
                type="button"
                class={`saji-tag saji-check ${sajiDone()[item.key] ? "done" : ""}`}
                aria-pressed={!!sajiDone()[item.key]}
                onClick={() =>
                  setSajiDone((m) => ({ ...m, [item.key]: !m[item.key] }))
                }
              >
                <b>{item.letter}</b> {item.label}{" "}
                {sajiDone()[item.key] ? "✓" : ""}
              </button>
            )}
          </For>
        </div>
        <div class="small muted">
          Centang tiap langkah saat kunjungan — daftar centang hanya di panel
          ini, hasil resmi tetap dicatat lewat formulir hasil.
        </div>
      </section>

      <Show
        when={
          props.onSendParentMessage &&
          !isDoneStatus(task().status) &&
          task().status !== "CLOSED"
        }
      >
        <section class="kader-detail-section">
          <h3>WhatsApp ke ibu</h3>
          <div class="small muted" style={{ "margin-bottom": "8px" }}>
            Hanya template resmi posyandu yang bisa dikirim dari sini — teks
            bebas tetap diperiksa bidan.
          </div>
          <div style={{ display: "flex", gap: "8px", "flex-wrap": "wrap" }}>
            <Show
              when={["ASSIGNED", "IN_PROGRESS", "RESCHEDULED"].includes(
                task().status,
              )}
            >
              <button
                type="button"
                class="btn btn-outline btn-sm"
                disabled={props.busy}
                onClick={() => props.onSendParentMessage?.("reminder")}
              >
                Kirim pengingat kunjungan
              </button>
            </Show>
            <Show when={outcomes().length > 0}>
              <button
                type="button"
                class="btn btn-outline btn-sm"
                disabled={props.busy}
                onClick={() => props.onSendParentMessage?.("followup")}
              >
                Kirim tindak lanjut (template)
              </button>
            </Show>
          </div>
          <Show when={messages().length > 0}>
            <div style={{ "margin-top": "12px" }}>
              <For each={messages()}>
                {(m: any) => (
                  <div class="msg-item">
                    <div class="small muted">
                      {m.recipient_type === "PARENT" ? "Ke ibu" : "Ke kader"} ·{" "}
                      {m.template_code} · {fmtWhen(m.sent_at ?? m.created_at)}
                      {m.reply_code ? (
                        <>
                          {" "}
                          · balasan ibu:{" "}
                          {PARENT_REPLY_LABELS[m.reply_code] ?? m.reply_code}
                        </>
                      ) : null}
                    </div>
                    <Show when={m.rendered_body}>
                      <div class="small" style={{ "margin-top": "4px" }}>
                        {String(m.rendered_body).slice(0, 300)}
                      </div>
                    </Show>
                  </div>
                )}
              </For>
            </div>
          </Show>
        </section>
      </Show>

      <Show when={canStart() && !props.showOutcomeForm}>
        <button
          class="btn btn-lg"
          disabled={props.busy}
          onClick={props.onStartVisit}
        >
          {props.busy
            ? "Memulai…"
            : isRescheduled()
              ? "Mulai Kunjungan Ulang"
              : "Mulai Kunjungan"}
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

      <Show when={isRescheduled() && outcomes().length > 0 && !showForm()}>
        <div class="small muted" style={{ "margin-top": "10px" }}>
          Hasil kunjungan sebelumnya pada tugas ini:
          <For each={outcomes()}>
            {(o: any) => (
              <div>
                · {outcomeLabel(o.outcome_code)} ({fmtWhen(o.reported_at)})
                {o.notes ? ` — ${o.notes}` : ""}
              </div>
            )}
          </For>
        </div>
      </Show>

      <Show when={showForm()}>
        <Show when={isRescheduled() && outcomes().length > 0}>
          <div class="small muted" style={{ "margin-bottom": "10px" }}>
            Mencatat hasil kunjungan ulang — hasil sebelumnya tetap tersimpan di
            riwayat tugas ini.
          </div>
        </Show>
        <KaderOutcomeForm
          busy={props.busy}
          outcome={props.outcome}
          notes={props.notes}
          dangerConfirmed={props.dangerConfirmed}
          onOutcomeChange={props.onOutcomeChange}
          onNotesChange={props.onNotesChange}
          onSave={props.onSaveOutcome}
        />
      </Show>

      <Show when={isDoneStatus(task().status) || task().status === "ESCALATED"}>
        <div
          style={{
            "margin-top": "12px",
            border: "1px solid var(--line)",
            "border-radius": "12px",
            padding: "12px 14px",
            background: "var(--surface-alt)",
          }}
        >
          <div class="outcome-group-label" style={{ "margin-top": "0" }}>
            {task().status === "ESCALATED"
              ? "Sudah dieskalasikan ke bidan"
              : "Hasil kunjungan"}
          </div>
          <Show
            when={outcomes().length > 0}
            fallback={
              <div>
                <Show when={task().outcome_code}>
                  <div>{outcomeLabel(task().outcome_code)}</div>
                </Show>
                <Show when={task().outcome_notes_saved}>
                  <div class="small muted">{task().outcome_notes_saved}</div>
                </Show>
              </div>
            }
          >
            <For each={outcomes()}>
              {(o: any) => (
                <div style={{ "margin-bottom": "6px" }}>
                  <div>
                    {outcomeLabel(o.outcome_code)}{" "}
                    <span class="small muted">· {fmtWhen(o.reported_at)}</span>
                  </div>
                  <Show when={o.notes}>
                    <div class="small muted">{o.notes}</div>
                  </Show>
                </div>
              )}
            </For>
          </Show>
          <Show when={task().status === "ESCALATED" && brief()?.referral}>
            <div style={{ "margin-top": "10px" }}>
              <ReferralStepper
                stepIndex={brief().referral.step_index ?? 0}
                rejected={brief().referral.status === "REJECTED"}
              />
              <div class="small muted">
                Status ini hanya bisa diubah bidan/puskesmas — kader tidak perlu
                bertindak lagi.
              </div>
            </div>
          </Show>
        </div>
      </Show>
    </div>
  );
}
