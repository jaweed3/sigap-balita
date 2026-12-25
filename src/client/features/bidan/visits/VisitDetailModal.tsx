import { createSignal, For, Show } from "solid-js";
import FieldError, { RequiredMark } from "@client/components/FieldError";
import { describedBy, focusFirstError } from "@client/lib/formValidation";
import { api, unwrap } from "@client/api";
import { FlagIcon } from "@client/components/Icons";
import Modal from "@client/components/Modal";
import {
  ageLabel,
  childDisplayName,
  motherLabel,
  parseJson,
  taskStatusLabel,
  taskStatusTone,
} from "@client/lib/format";
import type { ActFn } from "@client/features/bidan/shared/types";

const QUICK_POSTPONE_REASONS = [
  "Sudah ke bidan mandiri",
  "Sedang di luar kota",
  "Jadwal bulan depan",
];

interface VisitDetailModalProps {
  task: any;
  busy: boolean;
  postponingTaskId: string | null;
  reason: string;
  act: ActFn;
  onClose: () => void;
  onStartPostpone: (taskId: string) => void;
  onReasonChange: (reason: string) => void;
  onApproveRequest: (task: any) => void;
}

/** Popup detail kunjungan ibu: alasan flag, penundaan, dan persetujuan bidan. */
export default function VisitDetailModal(props: VisitDetailModalProps) {
  const t = () => props.task;
  const busy = () => props.busy;
  const postponing = () => props.postponingTaskId;
  const reason = () => props.reason;
  const act = props.act;
  const [reasonError, setReasonError] = createSignal("");

  function postpone() {
    if (!reason().trim()) {
      setReasonError("Alasan penundaan wajib diisi.");
      focusFirstError({ "postpone-reason": "x" }, ["postpone-reason"]);
      return;
    }
    setReasonError("");
    act(
      () =>
        unwrap(
          api.api.tasks({ id: t().id }).approve.post({
            action: "POSTPONE",
            reason: reason(),
          }) as any,
        ),
      `${childDisplayName(t())} ditunda.`,
    );
  }

  return (
    <Modal
      initialFocus="container"
      label={`Detail kunjungan ${childDisplayName(t())}`}
      onClose={props.onClose}
    >
      <div
        style={{
          display: "flex",
          "justify-content": "space-between",
          "align-items": "flex-start",
          gap: "12px",
          "margin-bottom": "12px",
        }}
      >
        <div>
          <div class="onboard-tag" style={{ "margin-bottom": "4px" }}>
            {motherLabel(t())} · {t().rt_rw}
          </div>
          <h2 style={{ margin: 0 }}>{childDisplayName(t())}</h2>
          <div class="small muted">Usia {ageLabel(t().date_of_birth)}</div>
          <div class="small muted">
            Ditugaskan ke:{" "}
            <b>{t().kader_label ?? "Kader wilayah belum ditetapkan"}</b>
          </div>
        </div>
        <span class={`chip chip-${taskStatusTone(t().status)}`}>
          {taskStatusLabel(t().status)}
        </span>
      </div>

      <div class="monitor-box" style={{ "margin-bottom": "16px" }}>
        <div class="monitor-section-title" style={{ "margin-bottom": "6px" }}>
          Apa yang terjadi
        </div>
        <ul
          style={{
            margin: 0,
            "padding-left": "18px",
            color: "var(--ink-soft)",
          }}
        >
          <For each={parseJson(t().reason_flags)}>
            {(f: any) => (
              <li
                style={{
                  "margin-bottom": "5px",
                  display: "flex",
                  gap: "8px",
                  "align-items": "flex-start",
                }}
              >
                <FlagIcon code={f.code} size={16} />
                <span>{f.detail}</span>
              </li>
            )}
          </For>
        </ul>
        <Show when={t().postponement_reason}>
          <div
            class="small"
            style={{ "margin-top": "8px", color: "var(--amber)" }}
          >
            Alasan ditunda: <b>{t().postponement_reason}</b>
          </div>
        </Show>
      </div>

      <Show when={postponing() === t().id}>
        <div style={{ "margin-bottom": "16px" }}>
          <div class="quick-reasons">
            <For each={QUICK_POSTPONE_REASONS}>
              {(qr) => (
                <button
                  type="button"
                  class="quick-chip"
                  onClick={() => props.onReasonChange(qr)}
                >
                  {qr}
                </button>
              )}
            </For>
          </div>
          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              postpone();
            }}
          >
            <div class="field">
              <label for="postpone-reason">
                Alasan penundaan
                <RequiredMark />
              </label>
              <div class="postpone-row">
                <input
                  id="postpone-reason"
                  type="text"
                  required
                  aria-invalid={reasonError() ? "true" : undefined}
                  aria-describedby={describedBy(
                    "postpone-reason",
                    reasonError() || undefined,
                  )}
                  placeholder="Alasan penundaan…"
                  value={reason()}
                  onInput={(e) => {
                    props.onReasonChange(e.currentTarget.value);
                    if (reasonError()) setReasonError("");
                  }}
                />
                <button
                  type="submit"
                  class="btn btn-rose btn-sm"
                  disabled={busy()}
                >
                  Simpan
                </button>
              </div>
              <FieldError
                id="postpone-reason"
                error={reasonError() || undefined}
              />
            </div>
          </form>
        </div>
      </Show>

      <div
        style={{
          display: "flex",
          "justify-content": "flex-end",
          gap: "8px",
          "flex-wrap": "wrap",
        }}
      >
        <Show when={t().status === "PENDING_MIDWIFE_APPROVAL"}>
          <Show when={postponing() !== t().id}>
            <button
              class="btn btn-outline btn-sm"
              disabled={busy()}
              onClick={() => props.onStartPostpone(t().id)}
            >
              Tunda
            </button>
          </Show>
          <button
            class="btn btn-sm"
            disabled={busy()}
            onClick={() => props.onApproveRequest(t())}
          >
            Setujui Kunjungan
          </button>
        </Show>
        <Show when={t().status === "DRAFT"}>
          <button
            class="btn btn-sm"
            disabled={busy()}
            onClick={() => props.onApproveRequest(t())}
          >
            Setujui Kembali
          </button>
        </Show>
        <span class="small muted" style={{ "margin-right": "auto" }}>
          Tekan <b>Esc</b> untuk menutup
        </span>
        <button class="btn btn-outline btn-sm" onClick={() => props.onClose()}>
          Tutup
        </button>
      </div>
    </Modal>
  );
}
