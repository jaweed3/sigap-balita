import type { DataVerificationItem, ScanFlag } from "@shared/types";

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
  /** Jalur kedua: balita yang datanya perlu diverifikasi bidan sebelum kunjungan. */
  verification: DataVerificationItem[];
  summary: ReturnType<
    typeof import("@server/modules/agent/domain/scan").computeSKDN
  >;
  /**
   * Keputusan bidan dari siklus sebelumnya yang dibawa ke run ini (UJI-01):
   * persetujuan & tundaan dipertahankan; tugas yang sudah berjalan di kader
   * tidak diduplikasi (tetap di siklus lamanya).
   */
  carried?: {
    approved: number;
    postponed: number;
    skippedActive: number;
    fromCycleId: string | null;
  };
}

export interface AgentOrchestrator {
  runScan(input: AgentRunInput): Promise<AgentRunResult>;
}
