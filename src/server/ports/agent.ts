import type { ScanFlag } from "../../shared/types";

/** Interface orkestrasi agen. Implementasi LLM dan deterministik berbagi kontrak ini. */
export interface AgentRunInput {
  posyanduId: string;
  importRunId: string;
  period: string;
  triggeredByUserId: string;
}

export interface AgentRunResult {
  cycleId: string;
  agentRunId: string;
  mode: "LLM" | "DETERMINISTIC_FALLBACK";
  flags: ScanFlag[];
  summary: ReturnType<typeof import("../domain/scan").computeSKDN>;
}

export interface AgentOrchestrator {
  runScan(input: AgentRunInput): Promise<AgentRunResult>;
}
