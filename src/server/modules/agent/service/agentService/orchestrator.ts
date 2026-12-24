import { computeSKDN } from "@server/modules/agent/domain/scan";
import { assembleScanTriage } from "@server/modules/agent/domain/triage";
import { buildCapacityQueue } from "@server/modules/agent/domain/capacityQueue";
import { parseScanConfig } from "@server/modules/settings/domain/bidanSettings";
import type {
  AgentOrchestrator,
  AgentRunInput,
  AgentRunResult,
} from "@server/ports/agent";
import {
  listChildren,
  listImmunizations,
  listMeasurements,
} from "@server/modules/children/repository/children";
import { findPosyandu } from "@server/modules/shared/repository/posyandus";
import { listKaderAssignmentsWithLabel } from "@server/modules/users/repository/users";
import { persistScanRun } from "@server/modules/agent/service/agentService/scanRun";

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
    const triage = assembleScanTriage({
      children,
      measurements,
      immunizations,
      period: input.period,
      weights: scanConfig.weights,
      absentMonthsTrigger: scanConfig.absentMonthsTrigger,
    });
    const flags = triage.needs_visit_flags;
    const capacity = buildCapacityQueue({
      period: input.period,
      flags,
      children,
      kaderAssignments: listKaderAssignmentsWithLabel(input.posyanduId),
      capacityPerKader: parseScanConfig(
        findPosyandu(input.posyanduId)?.scan_config,
      ).weeklyVisitCapacityPerKader,
    });

    return persistScanRun(input, summary, flags, {
      mode: "DETERMINISTIC_FALLBACK",
      provider: null,
      model: null,
      status: "FALLBACK_COMPLETED",
      verification: triage.needs_verification_items,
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
          output: {
            flags: flags.length,
            needs_visit: triage.needs_visit,
            needs_verification: triage.needs_verification,
            capacity_per_kader: capacity.summary.capacity_per_kader,
            active_count: capacity.summary.active_count,
            waitlist_count: capacity.summary.waitlist_count,
            assumption: capacity.summary.assumption,
          },
        },
      ],
    });
  }
}
