import { treaty } from "@elysiajs/eden";
import type { App } from "../server/index";
import type { OutcomeCode } from "../shared/types";
import type {
  getEvaluation,
  getSummary,
} from "../server/services/summary/dashboardSummary";
import type {
  getKaderChildren,
  getKaderSummary,
  getKaderTaskBrief,
} from "../server/services/summary/kaderSummary";
import type { listKaderTasks } from "../server/repositories/cycles";

export const api = treaty<App>(
  typeof window !== "undefined"
    ? window.location.origin
    : "http://localhost:3000",
);

/**
 * Legacy unwrap tanpa tipe — dipertahankan hanya untuk call-site lama
 * yang respons server-nya masih `unknown`. Kode baru wajib memakai
 * helper bertipe di bawah ini, bukan `unwrap(... as any)`.
 */
export async function unwrap(
  result: Promise<{ data: any; error: any }>,
): Promise<any> {
  const { data, error } = await result;
  if (error) {
    const value: unknown = error.value;
    const message =
      value &&
      typeof value === "object" &&
      "error" in value &&
      typeof value.error === "string"
        ? value.error
        : "Permintaan gagal. Coba lagi.";
    throw new Error(message);
  }
  if (data === null || data === undefined)
    throw new Error("Respons kosong dari server.");
  return data;
}

// ── Helper API bertipe (satu-satunya tempat cast batas treaty→DTO) ──
// Handler server mengembalikan `Response | DTO` (error auth), sehingga tipe
// treaty ikut tercemar Response. Cast terpusat di sini mengubahnya menjadi
// DTO murni; runtime tidak berubah (respons error sudah dibuang unwrap).

export type BidanSummary = Awaited<ReturnType<typeof getSummary>>;
export type BidanEvaluation = Awaited<ReturnType<typeof getEvaluation>>;
export type KaderSummary = Awaited<ReturnType<typeof getKaderSummary>>;
export type KaderTaskBrief = Awaited<ReturnType<typeof getKaderTaskBrief>>;
export type KaderChildren = Awaited<ReturnType<typeof getKaderChildren>>;
export type KaderTaskList = Awaited<ReturnType<typeof listKaderTasks>>;

async function typed<T>(
  result: Promise<{ data: unknown; error: any }>,
): Promise<T> {
  const data = await unwrap(result);
  return data as T;
}

export const bidanApi = {
  summary: () => typed<BidanSummary>(api.api.summary.get()),
  evaluation: () => typed<BidanEvaluation>(api.api.evaluation.get()),
  dispatchCycle: (cycleId: string) =>
    typed<{
      ok: boolean;
      dispatched: number;
      delivered: number;
      queued: number;
    }>(api.api.cycles({ id: cycleId }).dispatch.post()),
  sendFollowUp: (taskId: string, message: string) =>
    typed<{ ok: boolean; delivered: boolean; queued?: boolean }>(
      api.api.tasks({ id: taskId }).followup.post({ message }),
    ),
  closeCycle: (cycleId: string) =>
    typed<{ ok: boolean }>(api.api.cycles({ id: cycleId }).close.post()),
  resetDemo: () => typed<{ ok: boolean }>(api.api.demo.reset.post()),
};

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
