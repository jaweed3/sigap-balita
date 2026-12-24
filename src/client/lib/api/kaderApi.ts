import type { AbsenceReasonCode, OutcomeCode } from "@shared/types";
import { api, typed } from "@client/lib/api/transport";
import type {
  KaderChildren,
  KaderSummary,
  KaderTaskBrief,
  KaderTaskList,
} from "@client/lib/api/summaryTypes";

export interface KaderTaskQuery {
  scope?: "latest" | "history";
  q?: string;
  rt?: string;
  status?: string;
}

export interface KaderChildrenQueryParams {
  q?: string;
  rt?: string;
  status?: "all" | "attention" | "ok";
  page?: number;
  perPage?: number;
}

export interface OutcomePayload {
  outcome_code: OutcomeCode;
  notes?: string;
  absence_reason?: AbsenceReasonCode;
  promised_date?: string;
  /** Berat terstruktur kg (UNIDA-518); server menolak di luar 0-35. */
  weight_kg?: number;
  client_mutation_id: string;
}

export const kaderApi = {
  summary: () => typed<KaderSummary>(api.api.kader.summary.get()),
  tasksMine: (query: KaderTaskQuery = {}) =>
    typed<{ tasks: KaderTaskList }>(api.api.tasks.mine.get({ query })),
  brief: (taskId: string) =>
    typed<KaderTaskBrief>(api.api.kader.tasks({ id: taskId }).brief.get()),
  children: (query: KaderChildrenQueryParams = {}) =>
    typed<KaderChildren>(api.api.kader.children.get({ query })),
  startTask: (taskId: string) =>
    typed<{ ok: boolean }>(api.api.tasks({ id: taskId }).start.post()),
  recordOutcome: (taskId: string, payload: OutcomePayload) =>
    typed<{ ok: boolean; status: string; duplicate?: boolean }>(
      api.api.tasks({ id: taskId }).outcome.post(payload),
    ),
  updateMotherPhone: (childId: string, phone: string) =>
    typed<{ ok: boolean; phone: string }>(
      api.api.children({ childId }).phone.post({ phone }),
    ),
  parentMessage: (taskId: string, kind: "reminder" | "followup") =>
    typed<{
      ok: boolean;
      delivered: boolean;
      queued?: boolean;
      duplicate?: boolean;
      templateCode: string;
    }>(
      (api.api.kader.tasks({ id: taskId }) as any)["parent-message"].post({
        kind,
      }),
    ),
};
