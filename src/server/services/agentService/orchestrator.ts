import { computeSKDN, scanMissingServices } from "../../domain/scan";
import type {
  AgentOrchestrator,
  AgentRunInput,
  AgentRunResult,
} from "../../ports/agent";
import {
  listChildren,
  listImmunizations,
  listMeasurements,
} from "../../repositories/children";
import { findPosyandu } from "../../repositories/posyandus";
import { parseScanConfig } from "../../domain/bidanSettings";
import { persistScanRun } from "./scanRun";

/**
 * Orkestrator deterministik: menjalankan domain services yang sama yang
 * nantinya dipanggil LLM tool-calling. Mode fallback ini adalah jalur
 * produksi saat provider LLM tidak tersedia — bukan sekadar stub demo.
 */
export class DeterministicAgentOrchestrator implements AgentOrchestrator {
  async runScan(input: AgentRunInput): Promise<AgentRunResult> {
    const children = listChildren(input.posyanduId);
    const measurements = listMeasurements(input.posyanduId);
    const immunizations = listImmunizations(input.posyanduId);

    const summary = computeSKDN({
      children,
      measurements,
      period: input.period,
    });
    const scanConfig = parseScanConfig(
      findPosyandu(input.posyanduId)?.scan_config,
    );
    const flags = scanMissingServices({
      children,
      measurements,
      immunizations,
      period: input.period,
      weights: scanConfig.weights,
      absentMonthsTrigger: scanConfig.absentMonthsTrigger,
    });

    return persistScanRun(input, summary, flags, {
      mode: "DETERMINISTIC_FALLBACK",
      provider: null,
      model: null,
      status: "FALLBACK_COMPLETED",
      steps: [
        {
          name: "import_source_exports",
          output: {
            children: children.length,
            measurements: measurements.length,
            immunizations: immunizations.length,
          },
        },
        {
          name: "compute_skdn",
          input: { period: input.period },
          output: {
            period: input.period,
            S: summary.S,
            K: summary.K,
            D: summary.D,
            N: summary.N,
          },
        },
        {
          name: "scan_missing_services",
          input: { period: input.period },
          output: { flags: flags.length },
        },
      ],
    });
  }
}
