import type { DataVerificationItem, ScanFlag } from "../../../shared/types";
import type { ReminderDraft } from "../../domain/agentTools/reminderDraft";
import type { ScanSummary, ToolStepRecord } from "../agentService/scanRun";

export interface ToolLoopResult {
  summary: ScanSummary;
  flags: ScanFlag[];
  /** Daftar verifikasi data kanonis dari jalur kedua hasil scan. */
  verification: DataVerificationItem[];
  steps: ToolStepRecord[];
  narrative: string | null;
  iterations: number;
  /** Draf kanonis per child_alias dari tool draft_reminder_message. */
  reminderDrafts?: Record<string, ReminderDraft>;
}

/** Chat terstruktur OpenAI-compatible: terima messages, kembalikan JSON respons mentah. */
export type ChatFn = (messages: unknown[]) => Promise<any>;
