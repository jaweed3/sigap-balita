import { api, typed } from "@client/lib/api/transport";
import type {
  AgentTrace,
  AuditTrail,
  BidanEvaluation,
  BidanSummary,
  ChildDetail,
  WaMessages,
} from "@client/lib/api/summaryTypes";
import type {
  BidanSettings,
  ImportRunDetail,
  ImportRowsResult,
  ManagedUser,
  PreReminderPreview,
  PreReminderResult,
  ScanConfigPatch,
} from "@client/lib/api/bidanTypes";
import type {
  ReminderDraftActionResponse,
  ReminderDraftApproveResponse,
} from "@shared/types";

export const bidanApi = {
  summary: () => typed<BidanSummary>(api.api.summary.get()),
  agentTrace: () => typed<AgentTrace>(api.api["agent-trace"].get()),
  auditTrail: () => typed<AuditTrail>(api.api["audit-trail"].get()),
  messages: () => typed<WaMessages>(api.api.messages.get()),
  childDetail: (childId: string) =>
    typed<ChildDetail>(api.api.children({ childId }).detail.get()),
  settings: () => typed<BidanSettings>(api.api.settings.get()),
  updateScanConfig: (patch: ScanConfigPatch) =>
    typed<BidanSettings>(api.api.settings["scan-config"].put(patch)),
  updateMessageTemplate: (text: string, code?: string) =>
    typed<BidanSettings>(
      api.api.settings["message-template"].put({ text, code }),
    ),
  sendPreReminders: (payload: { posyandu_date: string; offset_days: number }) =>
    typed<PreReminderResult>(api.api["pre-reminders"].post(payload)),
  previewPreReminders: (payload: {
    posyandu_date: string;
    offset_days: number;
  }) =>
    typed<PreReminderPreview>(api.api["pre-reminders"].preview.post(payload)),
  updateKaderAssignment: (
    id: string,
    payload: { rt_rw: string; dasawisma: string | null },
  ) => typed<BidanSettings>(api.api["kader-assignments"]({ id }).put(payload)),
  latestImport: () =>
    typed<{ importRun: ImportRunDetail | null }>(api.api.imports.latest.get()),
  importHistory: () =>
    typed<{ imports: ImportRunDetail[] }>(api.api.imports.get()),
  importDetail: (id: string) =>
    typed<ImportRunDetail>(api.api.imports({ id }).get()),
  confirmImport: (id: string) =>
    typed<{ ok: boolean } & ImportRunDetail>(
      api.api.imports({ id }).confirm.post(),
    ),
  fixImportRow: (
    importRunId: string,
    rowId: string,
    payload: Record<string, string>,
  ) =>
    typed<{ ok: boolean } & ImportRunDetail>(
      api.api
        .imports({ id: importRunId })
        .rows({ rowId })
        .fix.post({ payload }),
    ),
  importRows: (
    id: string,
    file: string,
    page: number,
    perPage = 25,
    verdict?: "REJECTED" | "DUPLICATE" | "ACCEPTED",
  ) =>
    typed<ImportRowsResult>(
      api.api
        .imports({ id })
        .rows.get({ query: { file, page, perPage, verdict } }),
    ),
  // Unggah multipart langsung via fetch: treaty tidak meneruskan FormData
  // file dengan mulus, dan respons error memakai bentuk yang sama.
  uploadImport: async (form: FormData): Promise<ImportRunDetail> => {
    const res = await fetch("/api/imports", {
      method: "POST",
      body: form,
      credentials: "same-origin",
    });
    const data: unknown = await res.json().catch(() => null);
    if (!res.ok) {
      const message =
        data &&
        typeof data === "object" &&
        "error" in data &&
        typeof (data as { error?: unknown }).error === "string"
          ? (data as { error: string }).error
          : "Unggah impor gagal. Coba lagi.";
      throw new Error(message);
    }
    return data as ImportRunDetail;
  },
  evaluation: () => typed<BidanEvaluation>(api.api.evaluation.get()),
  dispatchCycle: (cycleId: string) =>
    typed<{
      ok: boolean;
      dispatched: number;
      delivered: number;
      queued: number;
    }>(api.api.cycles({ id: cycleId }).dispatch.post()),
  reminderDraft: (taskId: string) =>
    typed<ReminderDraftActionResponse>(
      api.api.tasks({ id: taskId })["reminder-draft"].get(),
    ),
  editReminderDraft: (
    taskId: string,
    payload: { text?: string; priority_score?: number },
  ) =>
    typed<ReminderDraftActionResponse>(
      api.api.tasks({ id: taskId })["reminder-draft"].put(payload),
    ),
  rejectReminderDraft: (taskId: string, reason: string) =>
    typed<ReminderDraftActionResponse>(
      api.api.tasks({ id: taskId })["reminder-draft"].reject.post({ reason }),
    ),
  approveReminderDraft: (taskId: string) =>
    typed<ReminderDraftApproveResponse>(
      api.api.tasks({ id: taskId })["reminder-draft"].approve.post({}),
    ),
  approveAndDispatch: (taskId: string, assignedKaderId?: string) =>
    typed<{
      ok: boolean;
      dispatched: number;
      delivered: number;
      queued: number;
      kader_id: string;
      kader_label: string;
    }>(
      api.api
        .tasks({ id: taskId })
        ["approve-dispatch"].post(
          assignedKaderId ? { assigned_kader_id: assignedKaderId } : {},
        ),
    ),
  sendFollowUp: (taskId: string, message: string) =>
    typed<{ ok: boolean; delivered: boolean; queued?: boolean }>(
      api.api.tasks({ id: taskId }).followup.post({ message }),
    ),
  closeCycle: (cycleId: string) =>
    typed<{ ok: boolean }>(api.api.cycles({ id: cycleId }).close.post()),
  resetDemo: () => typed<{ ok: boolean }>(api.api.demo.reset.post()),
  users: () => typed<{ users: ManagedUser[] }>(api.api.users.get()),
  createKader: (payload: {
    display_name: string;
    username: string;
    email: string | null;
    password: string | null;
    rt_rw: string | null;
    dasawisma: string | null;
  }) =>
    typed<{ user: ManagedUser; temp_password: string | null }>(
      api.api.users.post(payload),
    ),
  setKaderActive: (id: string, active: boolean) =>
    typed<{ user: ManagedUser }>(api.api.users({ id }).active.put({ active })),
  resetKaderPassword: (id: string) =>
    typed<{ user: ManagedUser; temp_password: string | null }>(
      api.api.users({ id })["reset-password"].post({}),
    ),
};
