import { createSignal, For, Show } from "solid-js";
import { bidanApi } from "@client/api";
import BabyAvatar from "@client/components/BabyAvatar";
import { IconUsers } from "@client/components/Icons";
import {
  draftFollowUpMessage,
  validateFollowUpMessage,
} from "@shared/followUp";
import FieldError, {
  FieldHelper,
  RequiredMark,
} from "@client/components/FieldError";
import { describedBy, focusFirstError } from "@client/lib/formValidation";
import {
  childDisplayName,
  fmtDateOnly,
  motherLabel,
  outcomeLabel,
  parseJson,
  periodLabelHuman,
} from "@client/lib/format";
import { ABSENCE_REASON_LABELS } from "@shared/types";
import type { ActFn } from "@client/features/bidan/shared/types";
import AccordionSection from "@client/features/bidan/eval/AccordionSection";

interface ParentFollowUpPanelProps {
  taskOutcomes: any[];
  posyanduName?: string;
  busy: boolean;
  act: ActFn;
  draftFor: string | null;
  draftTexts: Record<string, string>;
  onToggleDraft: (taskId: string) => void;
  onDraftInput: (taskId: string, value: string) => void;
  /** Dipanggil sesudah kirim berhasil — halaman memuat ulang log WA. */
  onSent?: () => void;
}

export default function ParentFollowUpPanel(props: ParentFollowUpPanelProps) {
  const outcomes = () => props.taskOutcomes ?? [];
  const summary = () =>
    outcomes().length > 0
      ? `${outcomes().length} hasil kunjungan menunggu tindak lanjut`
      : "Tidak ada hasil kunjungan untuk ditindaklanjuti.";

  return (
    <AccordionSection
      icon={<IconUsers size={20} />}
      title="Tindak lanjut orang tua"
      summary={summary()}
    >
      <Show
        when={outcomes().length > 0}
        fallback={
          <p class="small muted" style={{ margin: 0 }}>
            Tidak ada hasil kunjungan untuk ditindaklanjuti.
          </p>
        }
      >
        <For each={outcomes()}>
          {(o: any) => {
            const makeDraft = () =>
              draftFollowUpMessage({
                outcomeCode: o.outcome_code,
                motherName: o.mother_name,
                childName: o.child_name,
                posyanduName: props.posyanduName,
                reasonFlags: parseJson(o.reason_flags),
              });
            return (
              <div
                style={{
                  padding: "10px 0",
                  "border-bottom": "1px solid var(--line)",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    "align-items": "center",
                    gap: "10px",
                    "flex-wrap": "wrap",
                  }}
                >
                  <BabyAvatar child={o} size={40} />
                  <div style={{ flex: "1", "min-width": "160px" }}>
                    <strong>{childDisplayName(o)}</strong>
                    <div class="small muted">
                      {motherLabel(o)} · {o.rt_rw} · kader {o.kader_label}
                      {o.period_label
                        ? ` · siklus ${periodLabelHuman(o.period_label)}`
                        : ""}
                      {o.absence_reason
                        ? ` · alasan: ${ABSENCE_REASON_LABELS[o.absence_reason as keyof typeof ABSENCE_REASON_LABELS] ?? o.absence_reason}`
                        : ""}
                      {o.promised_date
                        ? ` · janji: ${fmtDateOnly(o.promised_date)}`
                        : ""}
                    </div>
                  </div>
                  <span class="chip chip-teal">
                    {outcomeLabel(o.outcome_code)}
                  </span>
                  <button
                    type="button"
                    class="btn btn-outline btn-sm"
                    onClick={() => props.onToggleDraft(o.task_id)}
                  >
                    {props.draftFor === o.task_id ? "Tutup draf" : "Draf WA"}
                  </button>
                </div>
                <Show when={props.draftFor === o.task_id}>
                  <FollowUpDraftForm
                    taskId={o.task_id}
                    motherLabelText={motherLabel(o)}
                    agentDraft={makeDraft()}
                    text={props.draftTexts[o.task_id] ?? makeDraft()}
                    busy={props.busy}
                    act={props.act}
                    onInput={(value) => props.onDraftInput(o.task_id, value)}
                    onSent={props.onSent}
                  />
                </Show>
              </div>
            );
          }}
        </For>
      </Show>
    </AccordionSection>
  );
}

/**
 * Form draf WA satu hasil kunjungan (UNIDA-504): label terasosiasi,
 * wajib isi + maks 1000 karakter divalidasi inline (aria-invalid/
 * describedby, fokus ke field saat error) sebelum kirim, indikator
 * bila teks sudah diubah dari usulan agen, dan tombol buang perubahan
 * berkonfirmasi. Teks draf hidup di halaman, jadi menutup draf tidak
 * membuang isian.
 */
function FollowUpDraftForm(props: {
  taskId: string;
  motherLabelText: string;
  agentDraft: string;
  text: string;
  busy: boolean;
  act: ActFn;
  onInput: (value: string) => void;
  onSent?: () => void;
}) {
  const [error, setError] = createSignal("");
  const inputId = `followup-draft-${props.taskId}`;
  const dirty = () => props.text !== props.agentDraft;

  function submit() {
    const problem = validateFollowUpMessage(props.text);
    if (problem) {
      setError(problem);
      focusFirstError({ [inputId]: problem }, [inputId]);
      return;
    }
    setError("");
    void props
      .act(
        async () => bidanApi.sendFollowUp(props.taskId, props.text),
        `Pesan tindak lanjut diproses untuk ${props.motherLabelText}.`,
      )
      .then(() => props.onSent?.());
  }

  function discard() {
    if (!window.confirm("Buang perubahan draf dan kembali ke usulan agen?"))
      return;
    setError("");
    props.onInput(props.agentDraft);
  }

  return (
    <form
      noValidate
      style={{ "margin-top": "10px" }}
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div class="field" style={{ "margin-bottom": "8px" }}>
        <label for={inputId}>
          Pesan tindak lanjut untuk {props.motherLabelText}
          <RequiredMark />
        </label>
        <textarea
          id={inputId}
          rows={4}
          required
          aria-invalid={error() ? "true" : undefined}
          aria-describedby={describedBy(inputId, error() || undefined, true)}
          value={props.text}
          onInput={(e) => {
            props.onInput(e.currentTarget.value);
            if (error()) setError("");
          }}
        />
        <FieldHelper id={inputId}>
          Draf agen — periksa & ubah dulu sebelum kirim. Maksimal 1000 karakter.
        </FieldHelper>
        <FieldError id={inputId} error={error() || undefined} />
      </div>
      <div
        style={{
          display: "flex",
          "align-items": "center",
          gap: "8px",
          "flex-wrap": "wrap",
        }}
      >
        <button type="submit" class="btn btn-sm" disabled={props.busy}>
          Kirim via WhatsApp
        </button>
        <Show when={dirty()}>
          <span class="dirty-indicator" role="status">
            Draf diubah dari usulan agen
          </span>
          <button
            type="button"
            class="btn btn-outline btn-sm"
            disabled={props.busy}
            onClick={discard}
          >
            Buang perubahan
          </button>
        </Show>
      </div>
    </form>
  );
}
