import type {
  getAgentTrace,
  getAuditTrail,
  getEvaluation,
  getSummary,
  getWaMessages,
} from "@server/modules/summary/service/summary/dashboardSummary";
import type { getChildDetail } from "@server/modules/summary/service/summary/childDetail";
import type {
  getKaderChildren,
  getKaderSummary,
  getKaderTaskBrief,
} from "@server/modules/summary/service/summary/kaderSummary";
import type { listKaderTasks } from "@server/modules/cycles/repository/cycles";

export type BidanSummary = Awaited<ReturnType<typeof getSummary>>;
export type BidanEvaluation = Awaited<ReturnType<typeof getEvaluation>>;
export type KaderSummary = Awaited<ReturnType<typeof getKaderSummary>>;
export type KaderTaskBrief = Awaited<ReturnType<typeof getKaderTaskBrief>>;
export type KaderChildren = Awaited<ReturnType<typeof getKaderChildren>>;
export type KaderTaskList = Awaited<ReturnType<typeof listKaderTasks>>;
export type AgentTrace = Awaited<ReturnType<typeof getAgentTrace>>;
export type AuditTrail = Awaited<ReturnType<typeof getAuditTrail>>;
export type WaMessages = Awaited<ReturnType<typeof getWaMessages>>;
export type ChildDetail = Awaited<ReturnType<typeof getChildDetail>>;
