/**
 * Fasad API klien — barrel publik lama.
 * Implementasi terpecah per domain di lib/api/:
 * transport (treaty + cache ETag + unwrap), tipe turunan summary,
 * tipe bidan (impor & pengaturan), bidanApi, kaderApi.
 */
export { api, NetworkError, typed, unwrap } from "./lib/api/transport";
export { bidanApi } from "./lib/api/bidanApi";
export { kaderApi } from "./lib/api/kaderApi";
export type {
  AgentTrace,
  AuditTrail,
  BidanEvaluation,
  BidanSummary,
  ChildDetail,
  KaderChildren,
  KaderSummary,
  KaderTaskBrief,
  KaderTaskList,
  WaMessages,
} from "./lib/api/summaryTypes";
export type {
  BidanScanConfig,
  BidanSettings,
  ImportFileReport,
  ImportRowError,
  ImportRowsResult,
  ImportRowView,
  ImportRunDetail,
  KaderAssignment,
  ManagedUser,
  PreReminderPreview,
  PreReminderResult,
  ScanConfigPatch,
  ScanWeights,
} from "./lib/api/bidanTypes";
export type {
  KaderChildrenQueryParams,
  KaderTaskQuery,
  OutcomePayload,
} from "./lib/api/kaderApi";
