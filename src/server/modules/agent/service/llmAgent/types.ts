import type { ScanFlag } from "@shared/types";
import type {
  ScanSummary,
  ToolStepRecord,
} from "@server/modules/agent/service/agentService/scanRun";

export interface ToolLoopResult {
  summary: ScanSummary;
  flags: ScanFlag[];
  steps: ToolStepRecord[];
  narrative: string | null;
  iterations: number;
}

/** Chat terstruktur OpenAI-compatible: terima messages, kembalikan JSON respons mentah. */
export type ChatFn = (messages: unknown[]) => Promise<any>;
