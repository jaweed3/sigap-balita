import { createEffect, createSignal, Show } from "solid-js";
import { canStartKaderTask } from "@shared/kaderSummary";
import {
  PARENT_REPLY_LABELS,
  type AbsenceReasonCode,
  type OutcomeCode,
} from "@shared/types";
import { isDoneStatus } from "@client/features/kader/task-detail/outcomes";
import BriefHistorySection from "@client/features/kader/task-detail/BriefHistorySection";
import ChildHealthSection from "@client/features/kader/task-detail/ChildHealthSection";
import MotherPhoneSection from "@client/features/kader/task-detail/MotherPhoneSection";
import OutcomeFormSection from "@client/features/kader/task-detail/OutcomeFormSection";
import OutcomeResultPanel from "@client/features/kader/task-detail/OutcomeResultPanel";
import ParentWaSection from "@client/features/kader/task-detail/ParentWaSection";
import RescheduledOutcomeList from "@client/features/kader/task-detail/RescheduledOutcomeList";
import SajiSection from "@client/features/kader/task-detail/SajiSection";
import StartVisitActions from "@client/features/kader/task-detail/StartVisitActions";
import TaskHeader from "@client/features/kader/task-detail/TaskHeader";
import WhyVisitSection from "@client/features/kader/task-detail/WhyVisitSection";
import { fmtWhen } from "@client/features/kader/task-detail/kaderTaskShared";

interface KaderTaskDetailProps {
  task: any;
  brief?: any | null;
  busy: boolean;
  loadingBrief?: boolean;
  showOutcomeForm: boolean;
  outcome: OutcomeCode;
  notes: string;
  absenceReason?: AbsenceReasonCode | "";
  promisedDate?: string;
  dangerConfirmed?: boolean;
  onBack: () => void;
  onStartVisit: () => void;
  onShowOutcomeForm: () => void;
  onOutcomeChange: (code: OutcomeCode) => void;
  onNotesChange: (notes: string) => void;
  onAbsenceReasonChange?: (code: AbsenceReasonCode | "") => void;
  onPromisedDateChange?: (date: string) => void;
  onSaveOutcome: (weightKg?: number) => void;
  onSaveMotherPhone?: (phone: string) => void;
  onSendParentMessage?: (kind: "reminder" | "followup") => void;
}

/** Panel detail satu tugas: brief keluarga, riwayat singkat, balasan ibu, SAJI, formulir hasil. */
export default function KaderTaskDetail(props: KaderTaskDetailProps) {
  const brief = () => props.brief ?? null;
  // Nomor ibu + field kesehatan datang dari brief satu tugas ini
  // (minimisasi UNIDA-513: daftar tugas tidak lagi membawanya).
  const task = () => ({
    ...props.task,
    mother_phone:
      brief()?.child?.mother_phone ?? props.task?.mother_phone ?? null,
    health_history:
      brief()?.child?.health_history ?? props.task?.health_history ?? null,
    allergies: brief()?.child?.allergies ?? props.task?.allergies ?? null,
    blood_type: brief()?.child?.blood_type ?? props.task?.blood_type ?? null,
  });
  const [phoneInput, setPhoneInput] = createSignal("");
  const [sajiDone, setSajiDone] = createSignal<Record<string, boolean>>({});

  createEffect(() => {
    setPhoneInput(task().mother_phone ?? "");
  });
  // Checklist SAJI mulai bersih untuk setiap tugas yang dibuka — hanya saat
  // ID tugas benar-benar berganti. Reload sesudah mulai kunjungan mengganti
  // objek tugas dengan ID yang sama; tanpa guard ini effect ikut re-run
  // (prop `task` berubah referensi) dan centang SAJI hilang di tengah jalan.
  let lastSajiTaskId = "";
  createEffect(() => {
    const id = props.task?.id ?? "";
    if (id !== lastSajiTaskId) {
      lastSajiTaskId = id;
      setSajiDone({});
    }
  });

  const canStart = () => canStartKaderTask(task().status);
  const showForm = () =>
    task().status === "IN_PROGRESS" || (canStart() && props.showOutcomeForm);
  const outcomes = () => brief()?.outcomes ?? [];
  const messages = () => brief()?.messages ?? [];
  const replyLabel = () =>
    task().reply_code
      ? `${PARENT_REPLY_LABELS[task().reply_code] ?? task().reply_code}${task().reply_at ? ` · ${fmtWhen(task().reply_at)}` : ""}`
      : "";
  const isRescheduled = () => task().status === "RESCHEDULED";

  return (
    <div class="panel">
      <TaskHeader task={task()} onBack={props.onBack} />

      <Show when={props.onSaveMotherPhone}>
        <MotherPhoneSection
          task={task()}
          replyLabel={replyLabel()}
          busy={props.busy}
          phoneInput={phoneInput()}
          onPhoneInputChange={setPhoneInput}
          onSaveMotherPhone={(phone) => props.onSaveMotherPhone?.(phone)}
        />
      </Show>

      <WhyVisitSection task={task()} />

      <ChildHealthSection task={task()} />

      <BriefHistorySection
        brief={brief()}
        loadingBrief={props.loadingBrief}
        taskId={task().id}
      />

      <SajiSection
        sajiDone={sajiDone()}
        onToggleSaji={(key) => setSajiDone((m) => ({ ...m, [key]: !m[key] }))}
      />

      <Show
        when={
          props.onSendParentMessage &&
          !isDoneStatus(task().status) &&
          task().status !== "CLOSED"
        }
      >
        <ParentWaSection
          taskStatus={task().status}
          busy={props.busy}
          hasOutcomes={outcomes().length > 0}
          messages={messages()}
          onSendParentMessage={(kind) => props.onSendParentMessage?.(kind)}
        />
      </Show>

      <StartVisitActions
        canStart={canStart()}
        showOutcomeForm={props.showOutcomeForm}
        busy={props.busy}
        isRescheduled={isRescheduled()}
        onStartVisit={props.onStartVisit}
        onShowOutcomeForm={props.onShowOutcomeForm}
      />

      <Show when={isRescheduled() && outcomes().length > 0 && !showForm()}>
        <RescheduledOutcomeList outcomes={outcomes()} />
      </Show>

      <Show when={showForm()}>
        <OutcomeFormSection
          isRescheduled={isRescheduled()}
          hasOutcomes={outcomes().length > 0}
          busy={props.busy}
          outcome={props.outcome}
          notes={props.notes}
          absenceReason={props.absenceReason}
          promisedDate={props.promisedDate}
          dangerConfirmed={props.dangerConfirmed}
          onOutcomeChange={props.onOutcomeChange}
          onNotesChange={props.onNotesChange}
          onAbsenceReasonChange={props.onAbsenceReasonChange}
          onPromisedDateChange={props.onPromisedDateChange}
          onSaveOutcome={props.onSaveOutcome}
        />
      </Show>

      <Show when={isDoneStatus(task().status) || task().status === "ESCALATED"}>
        <OutcomeResultPanel
          task={task()}
          outcomes={outcomes()}
          referral={brief()?.referral}
        />
      </Show>
    </div>
  );
}
