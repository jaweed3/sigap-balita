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

/** Laporan impor Tahap 1 (unggah 3 CSV → laporan → konfirmasi bidan). */
export interface ImportFileReport {
  file: string;
  accepted: number;
  rejected: number;
}

export interface ImportRowError {
  id: string;
  source_file: string;
  row_number: number;
  error_code: string;
  error_message: string;
  resolution_status: string;
  created_at: string;
}

export interface ImportRunDetail {
  importRun: {
    id: string;
    period_label: string;
    status: string;
    accepted_count: number;
    rejected_count: number;
    confirmed_by: string | null;
    confirmed_at: string | null;
    created_at: string;
    files: ImportFileReport[];
  };
  errors: ImportRowError[];
  /** Evaluasi threshold penolakan utuh (halaman Validasi Impor). */
  validation: { blocked: boolean; reason: string | null };
}

export interface ImportRowView {
  row_number: number;
  payload: Record<string, string>;
  verdict: "ACCEPTED" | "REJECTED";
  error_code: string | null;
  error_message: string | null;
}

export interface ImportRowsResult {
  file: string;
  rows: ImportRowView[];
  page: number;
  perPage: number;
  totalPages: number;
  total: number;
  from: number;
  to: number;
}

/** Pengaturan bidan Tahap 0 (aturan pindaian, template, penugasan kader). */
export interface ScanWeights {
  absentCurrent: number;
  absentStreak: number;
  weightNotUp: number;
  immunizationMissed: number;
  ageUnder12: number;
}

export interface BidanScanConfig {
  absent_months_trigger: number;
  weekly_visit_capacity_per_kader: number;
  posyandu_schedule: string | null;
  weights: ScanWeights;
}

export interface KaderAssignment {
  id: string;
  kader_user_id: string;
  kader_label: string | null;
  rt_rw: string;
  dasawisma: string | null;
}

export interface BidanSettings {
  scan_config: BidanScanConfig;
  message_templates: { REMINDER_PARENT: string };
  kader_assignments: KaderAssignment[];
}

export interface ScanConfigPatch {
  absent_months_trigger?: number;
  weekly_visit_capacity_per_kader?: number;
  posyandu_schedule?: string | null;
  weights?: Partial<ScanWeights>;
}

export const bidanApi = {
  summary: () => typed<BidanSummary>(api.api.summary.get()),
  settings: () => typed<BidanSettings>(api.api.settings.get()),
  updateScanConfig: (patch: ScanConfigPatch) =>
    typed<BidanSettings>(api.api.settings["scan-config"].put(patch)),
  updateMessageTemplate: (text: string) =>
    typed<BidanSettings>(api.api.settings["message-template"].put({ text })),
  updateKaderAssignment: (
    id: string,
    payload: { rt_rw: string; dasawisma: string | null },
  ) => typed<BidanSettings>(api.api["kader-assignments"]({ id }).put(payload)),
  latestImport: () =>
    typed<{ importRun: ImportRunDetail | null }>(api.api.imports.latest.get()),
  importDetail: (id: string) =>
    typed<ImportRunDetail>(api.api.imports({ id }).get()),
  confirmImport: (id: string) =>
    typed<{ ok: boolean } & ImportRunDetail>(
      api.api.imports({ id }).confirm.post(),
    ),
  importRows: (id: string, file: string, page: number, perPage = 25) =>
    typed<ImportRowsResult>(
      api.api.imports({ id }).rows.get({ query: { file, page, perPage } }),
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
