// Fasad WorkflowService: delegasi ke modul per-domain di workflow/.
// DomainError tetap diekspor dari path lama agar import existing tidak berubah.
import type { Notifier } from "@server/ports/notifier";
import type { UserRow } from "@server/modules/users/repository/users";
import type { ParentReplyService } from "@server/modules/messages/service/parentReplyService";
import type { OutcomeCode } from "@shared/types";
import {
  approveAndDispatch,
  approveTask,
  postponeTask,
} from "@server/modules/shared/service/workflow/approval";
import {
  dispatchCycle,
  closeCycle,
} from "@server/modules/cycles/service/cycles";
import {
  previewPreReminders,
  sendDuePreReminders,
  sendFollowUp,
  sendPreReminders,
} from "@server/modules/cycles/service/reminders";
import {
  editReminderDraft,
  getReminderDraft,
  rejectReminderDraft,
} from "@server/modules/shared/service/workflow/reminderDraft";
import {
  createChild,
  updateMotherPhone,
} from "@server/modules/children/service/children";
import { updateChildProfile } from "@server/modules/children/service/childProfile";
import {
  getAntigenCatalog,
  updateAntigenCatalog,
} from "@server/modules/shared/service/workflow/antigenCatalog";
import {
  addImmunization,
  updateImmunization,
} from "@server/modules/children/service/immunizations";
import {
  decideRegisterUpdate,
  getNewRegisterDraft,
  sendRegisterInvite,
  sendRegisterInviteToNewPhone,
} from "@server/modules/children/service/registration";
import {
  recordOutcome,
  sendKaderParentMessage,
  startTask,
} from "@server/modules/cycles/service/kaderTasks";
import {
  createReferral,
  decideReferral,
  resolveReferral,
  sendReferral,
} from "@server/modules/referrals/service/referrals";

export { DomainError } from "@server/modules/shared/service/workflow/errors";

export class WorkflowService {
  constructor(
    private readonly notifier: Notifier,
    private readonly parentReplies: ParentReplyService,
  ) {}

  approveTask(actor: UserRow, taskId: string, assignedKaderId?: string): void {
    approveTask(actor, taskId, assignedKaderId);
  }

  async approveAndDispatch(
    actor: UserRow,
    taskId: string,
    assignedKaderId?: string,
  ) {
    return approveAndDispatch(this.notifier, actor, taskId, assignedKaderId);
  }

  postponeTask(actor: UserRow, taskId: string, reason: string): void {
    postponeTask(actor, taskId, reason);
  }

  getReminderDraft(actor: UserRow, taskId: string) {
    return getReminderDraft(actor, taskId);
  }

  editReminderDraft(
    actor: UserRow,
    taskId: string,
    input: { text?: string; priority_score?: number },
  ) {
    return editReminderDraft(actor, taskId, input);
  }

  rejectReminderDraft(actor: UserRow, taskId: string, reason?: string) {
    return rejectReminderDraft(actor, taskId, reason);
  }

  async dispatchCycle(actor: UserRow, cycleId: string) {
    return dispatchCycle(this.notifier, actor, cycleId);
  }

  async sendPreReminders(
    actor: UserRow,
    input: { posyanduDate: string; offsetDays: number },
  ) {
    return sendPreReminders(this.notifier, actor, input);
  }

  previewPreReminders(
    actor: UserRow,
    input: { posyanduDate: string; offsetDays: number },
  ) {
    return previewPreReminders(actor, input);
  }

  /** Scheduler harian: untuk tiap posyandu beraturan, kirim offset yang jatuh hari ini. */
  async sendDuePreReminders(): Promise<number> {
    return sendDuePreReminders(this.notifier);
  }

  async sendFollowUp(actor: UserRow, taskId: string, message: string) {
    return sendFollowUp(this.notifier, actor, taskId, message);
  }

  updateMotherPhone(actor: UserRow, childId: string, rawPhone: string) {
    return updateMotherPhone(actor, childId, rawPhone);
  }

  async sendRegisterInvite(actor: UserRow, childId: string) {
    return sendRegisterInvite(this.notifier, actor, childId);
  }

  createChild(
    actor: UserRow,
    input: {
      mother_name: string;
      mother_phone: string;
      child_name: string;
      date_of_birth: string;
      sex: "L" | "P";
      rt_rw: string;
      source?: "manual" | "whatsapp";
      health_history?: string | null;
      allergies?: string | null;
      blood_type?: string | null;
    },
  ) {
    return createChild(actor, input);
  }

  updateChildProfile(
    actor: UserRow,
    childId: string,
    input: {
      mother_name?: string;
      mother_phone?: string;
      child_name?: string;
      date_of_birth?: string;
      sex?: "L" | "P";
      rt_rw?: string;
      dasawisma?: string | null;
      health_history?: string | null;
      allergies?: string | null;
      blood_type?: string | null;
    },
  ) {
    return updateChildProfile(actor, childId, input);
  }

  getAntigenCatalog(actor: UserRow) {
    return getAntigenCatalog(actor);
  }

  updateAntigenCatalog(actor: UserRow, rawAntigens: unknown) {
    return updateAntigenCatalog(actor, rawAntigens);
  }

  addImmunization(
    actor: UserRow,
    childId: string,
    input: {
      antigen: string;
      dose_status: "GIVEN" | "DUE" | "MISSED";
      date_given?: string | null;
      due_date?: string | null;
      place?: string | null;
    },
  ) {
    return addImmunization(actor, childId, input);
  }

  async sendRegisterInviteToNewPhone(
    actor: UserRow,
    input: { phone: string; mother_name?: string },
  ) {
    return sendRegisterInviteToNewPhone(this.notifier, actor, input);
  }

  getNewRegisterDraft(actor: UserRow, rawPhone: string) {
    return getNewRegisterDraft(actor, rawPhone);
  }

  decideRegisterUpdate(
    actor: UserRow,
    childId: string,
    decision: "APPROVE" | "REJECT",
  ) {
    return decideRegisterUpdate(actor, childId, decision);
  }

  startTask(actor: UserRow, taskId: string): void {
    startTask(actor, taskId);
  }

  async sendKaderParentMessage(
    actor: UserRow,
    taskId: string,
    kind: "reminder" | "followup",
  ) {
    return sendKaderParentMessage(this.notifier, actor, taskId, kind);
  }

  recordOutcome(
    actor: UserRow,
    taskId: string,
    outcomeCode: OutcomeCode,
    notes: string | undefined,
    clientMutationId: string,
    extras?: {
      absenceReason?: string | null;
      promisedDate?: string | null;
      weightKg?: number | null;
    },
  ) {
    return recordOutcome(
      actor,
      taskId,
      outcomeCode,
      notes,
      clientMutationId,
      extras,
    );
  }

  async handleParentReply(input: Parameters<ParentReplyService["handle"]>[0]) {
    return this.parentReplies.handle(input);
  }

  /** Pintasan untuk callback masuk Baileys (resolusi balita dari nomor pengirim). */
  async handleParentReplyByPhone(
    fromPhone: string,
    body: string,
    messageId?: string | null,
    audio?: Parameters<ParentReplyService["handle"]>[0]["audio"],
  ) {
    return this.parentReplies.handleByPhone(
      fromPhone,
      body,
      messageId,
      audio ?? null,
    );
  }

  decideReferral(
    actor: UserRow,
    referralId: string,
    decision: "APPROVE" | "REJECT",
  ): void {
    decideReferral(actor, referralId, decision);
  }

  sendReferral(actor: UserRow, referralId: string): void {
    sendReferral(actor, referralId);
  }

  resolveReferral(actor: UserRow, referralId: string, notes?: string): void {
    resolveReferral(actor, referralId, notes);
  }

  createReferral(actor: UserRow, childId: string, reason: string) {
    return createReferral(actor, childId, reason);
  }

  updateImmunization(
    actor: UserRow,
    childId: string,
    immunizationId: string,
    doseStatus: "GIVEN" | "DUE" | "MISSED",
    dateGiven?: string,
    place?: string | null,
  ): void {
    updateImmunization(
      actor,
      childId,
      immunizationId,
      doseStatus,
      dateGiven,
      place,
    );
  }

  closeCycle(actor: UserRow, cycleId: string): void {
    closeCycle(actor, cycleId);
  }
}
