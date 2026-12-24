import { Show } from "solid-js";
import type { Accessor } from "solid-js";
import BabyAvatar from "@client/components/BabyAvatar";
import {
  ageLabel,
  childDisplayName,
  motherLabel,
  taskStatusLabel,
} from "@client/lib/format";
import type { AbsenceReasonCode, OutcomeCode, Role } from "@shared/types";
import KaderOutcomeForm from "@client/features/kader/task-detail/KaderOutcomeForm";
import { isActionableStatus } from "@client/features/kader/task-detail/outcomes";
import { CloseIcon } from "@client/components/agentMode/icons";
import { useModalFocus } from "@client/components/Modal";
import {
  biodataRows,
  childActions,
} from "@client/components/agentMode/childData";

interface ChildPopupProps {
  child: any;
  role: Role;
  onClose: () => void;
  onGoToHash: (hash: string) => void;
  amTaskStatus: Accessor<string | null>;
  amBusy: Accessor<boolean>;
  amShowForm: Accessor<boolean>;
  amOutcome: Accessor<OutcomeCode>;
  amNotes: Accessor<string>;
  amAbsence: Accessor<AbsenceReasonCode | "">;
  amPromised: Accessor<string>;
  amDanger: Accessor<boolean>;
  amFeedback: Accessor<{ kind: "success" | "error"; text: string } | null>;
  onOpenForm: () => void;
  onOutcomeChange: (code: OutcomeCode) => void;
  onNotesChange: (notes: string) => void;
  onAbsenceReasonChange: (code: AbsenceReasonCode | "") => void;
  onPromisedDateChange: (date: string) => void;
  onStartVisit: (taskId: string, childName: string) => void;
  onSaveOutcome: (taskId: string, child: any, weightKg?: number) => void;
}

export function ChildPopup(props: ChildPopupProps) {
  // Accessor: props.child berubah saat balita terpilih berganti
  // (klik anak lain di daftar) — jangan ditangkap sekali di mount.
  const child = () => props.child;
  let el: HTMLElement | undefined;
  // Popup non-modal di dalam Mode Agen: fokus awal + kembali saja,
  // tanpa trap/inert agar pencarian tetap bisa dipakai; Escape
  // hierarki milik AgentMode.
  useModalFocus(() => el, props.onClose, {
    trap: false,
    inert: false,
    escape: false,
    initialFocus: "container",
  });
  return (
    <section
      ref={el}
      class="agent-child-popup"
      role="dialog"
      aria-label={`Biodata ${childDisplayName(child())}`}
      tabIndex={-1}
    >
      <button
        type="button"
        class="agent-child-close"
        aria-label="Tutup biodata"
        title="Tutup biodata"
        onClick={() => {
          props.onClose();
        }}
      >
        <CloseIcon />
      </button>

      <header class="agent-child-head">
        <BabyAvatar child={child()} size={58} />
        <div>
          <h3>{childDisplayName(child())}</h3>
          <p>
            {motherLabel(child())}
            {child()?.date_of_birth
              ? ` · ${ageLabel(child().date_of_birth)}`
              : ""}
            {child()?.rt_rw ? ` · ${child().rt_rw}` : ""}
          </p>
        </div>
      </header>

      <dl class="agent-child-biodata">
        {biodataRows(child()).map((r) => (
          <>
            <dt>{r.label}</dt>
            <dd>{r.value}</dd>
          </>
        ))}
      </dl>

      <Show
        when={props.role === "BIDAN"}
        fallback={
          <Show
            when={child()?.active_task}
            fallback={
              <p class="agent-kader-none">
                Belum ada tugas kunjungan untuk balita ini.
              </p>
            }
          >
            {(t) => {
              const task = () => t();
              const st = () => props.amTaskStatus() ?? task()?.status;
              return (
                <div class="agent-kader-actions">
                  <p class="agent-kader-status">
                    Status tugas: <b>{taskStatusLabel(st())}</b>
                    {st() === "IN_PROGRESS" ? " — kamu sedang berkunjung" : ""}
                  </p>
                  <Show when={st() === "ASSIGNED" || st() === "RESCHEDULED"}>
                    <button
                      type="button"
                      class="agent-child-action"
                      disabled={props.amBusy()}
                      onClick={() =>
                        void props.onStartVisit(
                          task()?.id,
                          childDisplayName(child()),
                        )
                      }
                    >
                      {props.amBusy()
                        ? "Sebentar…"
                        : st() === "RESCHEDULED"
                          ? "Mulai Kunjungan Ulang"
                          : "Mulai Kunjungan"}
                    </button>
                  </Show>
                  <Show when={isActionableStatus(st()) && !props.amShowForm()}>
                    <button
                      type="button"
                      class="agent-child-action"
                      disabled={props.amBusy()}
                      onClick={() => props.onOpenForm()}
                    >
                      Catat Hasil Kunjungan
                    </button>
                  </Show>
                  <Show when={props.amShowForm()}>
                    <KaderOutcomeForm
                      busy={props.amBusy()}
                      outcome={props.amOutcome()}
                      notes={props.amNotes()}
                      absenceReason={props.amAbsence()}
                      promisedDate={props.amPromised()}
                      dangerConfirmed={props.amDanger()}
                      onOutcomeChange={props.onOutcomeChange}
                      onNotesChange={props.onNotesChange}
                      onAbsenceReasonChange={props.onAbsenceReasonChange}
                      onPromisedDateChange={props.onPromisedDateChange}
                      onSave={(weightKg) =>
                        props.onSaveOutcome(task()?.id, child(), weightKg)
                      }
                    />
                  </Show>
                  <Show when={props.amFeedback()}>
                    {(f) => (
                      <p
                        class={`agent-kader-feedback agent-kader-feedback--${f().kind}`}
                      >
                        {f().text}
                      </p>
                    )}
                  </Show>
                </div>
              );
            }}
          </Show>
        }
      >
        <div class="agent-child-actions">
          {childActions(child()).map((a) => {
            const Icon = a.icon;
            return (
              <button
                type="button"
                class="agent-child-action"
                onClick={() => {
                  if (a.label === "Lihat Profil") {
                    try {
                      sessionStorage.setItem(
                        "sigap_open_child",
                        JSON.stringify(child()),
                      );
                    } catch {
                      // Handoff gagal — tetap pindah ke daftar.
                    }
                  }
                  props.onGoToHash(a.hash);
                }}
              >
                <Icon /> <span>{a.label}</span>
              </button>
            );
          })}
        </div>
      </Show>
    </section>
  );
}
