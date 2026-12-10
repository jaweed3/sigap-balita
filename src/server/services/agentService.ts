import { nowIso, uuid } from "../infrastructure/db";
import { computeSKDN, scanMissingServices } from "../domain/scan";
import type { AgentOrchestrator, AgentRunInput, AgentRunResult } from "../interfaces/agent";
import { listChildren, listImmunizations, listMeasurements } from "../repositories/children";
import { insertAgentRun, insertCycle, insertReferral, insertTask, insertToolCall, setAgentRunCycle, setCycleAgentRun } from "../repositories/cycles";
import { listKaderAssignments } from "../repositories/users";
import { audit } from "../repositories/audit";
import { json } from "../infrastructure/db";

/**
 * Orkestrator deterministik: menjalankan domain services yang sama yang
 * nantinya dipanggil LLM tool-calling. Mode fallback ini adalah jalur
 * produksi saat provider LLM tidak tersedia — bukan sekadar stub demo.
 */
export class DeterministicAgentOrchestrator implements AgentOrchestrator {
  async runScan(input: AgentRunInput): Promise<AgentRunResult> {
    const now = nowIso();
    const children = listChildren(input.posyanduId);
    const measurements = listMeasurements(input.posyanduId);
    const immunizations = listImmunizations(input.posyanduId);
    const assignments = listKaderAssignments(input.posyanduId);

    const summary = computeSKDN({ children, measurements, period: input.period });
    const flags = scanMissingServices({ children, measurements, immunizations, period: input.period });

    const cycleId = uuid();
    const agentRunId = uuid();

    // agent_run dibuat lebih dulu (scan_cycle_id masih null) agar FK tidak melingkar;
    // setelah cycle ada, kedua ujungnya ditautkan.
    insertAgentRun({
      id: agentRunId, posyandu_id: input.posyanduId, import_run_id: input.importRunId, scan_cycle_id: null,
      triggered_by_type: "USER", triggered_by_user_id: input.triggeredByUserId,
      status: "FALLBACK_COMPLETED", mode: "DETERMINISTIC_FALLBACK", provider: null, model: null,
      input_summary: { period: input.period, children: children.length },
      output_summary: { flags: flags.length, summary },
      error_message: null, started_at: now, finished_at: now, created_at: now,
    });
    insertCycle({
      id: cycleId, posyandu_id: input.posyanduId, import_run_id: input.importRunId,
      agent_run_id: agentRunId, period_label: input.period,
      status: "PENDING_MIDWIFE_APPROVAL", summary: json(summary), created_at: now,
    });
    setAgentRunCycle(agentRunId, cycleId);
    setCycleAgentRun(cycleId, agentRunId);

    const taskFlags = flags.filter((f) => f.codes.some((c) => c !== "SOURCE_MARKER_BGM"));
    const steps: [string, Record<string, unknown>][] = [
      ["import_source_exports", { children: children.length, measurements: measurements.length, immunizations: immunizations.length }],
      ["scan_missing_services", { flags: flags.length }],
      ["build_home_visit_queue", { tasks: taskFlags.length }],
      ["request_midwife_approval", { status: "PENDING_MIDWIFE_APPROVAL" }],
    ];
    steps.forEach(([name, out], i) =>
      insertToolCall({ id: uuid(), agent_run_id: agentRunId, step_no: i + 1, tool_name: name, status: "COMPLETED", input_redacted: {}, output_summary: out, duration_ms: 10 + i * 5, created_at: now })
    );

    const kaderForRt = (rt: string) =>
      assignments.find((a) => a.rt_rw === rt)?.kader_user_id ?? assignments[0]?.kader_user_id;
    const childById = new Map(children.map((c) => [c.id, c]));

    for (const f of flags) {
      const child = childById.get(f.child_id);
      if (!child) continue;
      const taskCodes = f.codes.filter((c) => c !== "SOURCE_MARKER_BGM");
      if (taskCodes.length > 0) {
        const kaderId = kaderForRt(child.rt_rw);
        if (kaderId) {
          insertTask({
            id: uuid(), posyandu_id: input.posyanduId, cycle_id: cycleId, child_id: f.child_id,
            assigned_kader_id: kaderId,
            reason_flags: f.codes.map((code, i) => ({ code, detail: f.reasons[i] ?? code })),
            priority_score: f.priority_score, status: "PENDING_MIDWIFE_APPROVAL",
            created_at: now, updated_at: now,
          });
        }
      }
      if (f.needs_midwife_review) {
        insertReferral({
          id: uuid(), posyandu_id: input.posyanduId, cycle_id: cycleId, child_id: f.child_id, source_task_id: null,
          reason: f.reasons.filter((_, i) => f.codes[i] === "SOURCE_MARKER_BGM").join("; ") || "Penanda sumber memerlukan review bidan",
          status: "PENDING_MIDWIFE_APPROVAL", created_at: now, updated_at: now,
        });
      }
    }

    audit({ posyandu_id: input.posyanduId, actor_type: "AI_AGENT", entity_type: "scan_cycle", entity_id: cycleId, action: "SCAN_COMPLETED", tool_name: "scan_missing_services", payload: { flags: flags.length } });

    return { cycleId, agentRunId, mode: "DETERMINISTIC_FALLBACK", flags, summary };
  }
}
