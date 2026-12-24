import type { ScanFlag } from "@shared/types";
import type {
  ScanSummary,
  ToolStepRecord,
} from "@server/modules/agent/service/agentService/scanRun";
import {
  AGENT_TOOLS,
  type AgentToolDataset,
} from "@server/modules/agent/domain/agentTools/definitions";
import {
  computeSkdnTool,
  getRegisterOverview,
} from "@server/modules/agent/domain/agentTools/register";
import {
  clampViewLimit,
  scanTriage,
  scanView,
} from "@server/modules/agent/domain/agentTools/scanning";
import { getChildHistory } from "@server/modules/agent/domain/agentTools/childHistory";
import {
  getCoverageByRt,
  getKaderWorkload,
} from "@server/modules/agent/domain/agentTools/coverage";
import { draftHouseholdBrief } from "@server/modules/agent/domain/agentTools/brief";
import { buildCapacityQueue } from "@server/modules/agent/domain/capacityQueue";
import { proposeHomeVisitQueue } from "@server/modules/agent/domain/agentTools/queue";
import {
  draftReminderMessage,
  type ReminderDraft,
} from "@server/modules/agent/domain/agentTools/reminderDraft";
import { numArg } from "@server/modules/agent/service/llmAgent/narrative";

export interface ToolDispatchContext {
  dataset: AgentToolDataset;
  period: string;
  steps: ToolStepRecord[];
}

export interface ToolDispatchOutcome {
  result: unknown;
  summary?: ScanSummary;
  flags?: ScanFlag[];
  /** Draf kanonis yang disetujui server untuk diikat ke tugas saat persistensi. */
  reminderDraft?: ReminderDraft;
}

/**
 * Eksekusi satu tool call dan catat langkahnya. Hasil kanonis tool inti
 * (SKDN/scan) ikut dikembalikan supaya loop yang menyimpannya; error
 * eksekusi dilempar ke caller untuk diteruskan balik ke model.
 */
export function executeAgentTool(
  name: string,
  rawName: string,
  args: Record<string, unknown>,
  ctx: ToolDispatchContext,
): ToolDispatchOutcome {
  const { dataset: ds, period, steps } = ctx;
  let result: unknown;
  let summary: ScanSummary | undefined;
  let flags: ScanFlag[] | undefined;
  let reminderDraft: ReminderDraft | undefined;

  switch (name) {
    case "get_register_overview": {
      const overview = getRegisterOverview(ds, period);
      result = overview;
      steps.push({
        name,
        input: { period },
        output: {
          children: overview.children_active,
          measurements: overview.measurements_total,
          immunizations: overview.immunizations_total,
          periods_available: overview.periods_available.length,
        },
      });
      break;
    }
    case "compute_skdn": {
      summary = computeSkdnTool(ds, period);
      result = summary;
      steps.push({
        name: "compute_skdn",
        input: { period },
        output: {
          period,
          S: summary.S,
          K: summary.K,
          D: summary.D,
          N: summary.N,
        },
      });
      break;
    }
    case "scan_missing_services": {
      const triage = scanTriage(ds, period);
      flags = triage.needs_visit_flags; // kanonis: scan penuh, tak peduli saringan model
      const capacity = buildCapacityQueue({
        period,
        flags,
        children: ds.children,
        kaderAssignments: ds.kaderAssignments,
        capacityPerKader: ds.scanConfig?.weeklyVisitCapacityPerKader,
      });
      const limit = numArg(args.limit);
      const view = scanView(flags, {
        minPriority: numArg(args.min_priority),
        limit,
      });
      const displayLimit = clampViewLimit(limit);
      result = {
        period,
        total_flagged: flags.length,
        summary: {
          needs_visit: triage.needs_visit,
          needs_verification: triage.needs_verification,
        },
        capacity: capacity.summary,
        ringkasan: `${triage.needs_visit} anak perlu kunjungan atau review bidan; ${triage.needs_verification} anak perlu verifikasi data sebelum menentukan kunjungan. Kapasitas ${capacity.summary.capacity_per_kader} kunjungan per kader: ${capacity.summary.active_count} muat antrean aktif, ${capacity.summary.waitlist_count} masuk daftar tunggu terprioritas tanpa tugas aktif.`,
        shown: view.map((f) => ({
          child_alias:
            ds.children.find((c) => c.id === f.child_id)?.child_alias ??
            f.child_alias,
          codes: f.codes,
          reasons: f.reasons,
          priority_score: f.priority_score,
          needs_midwife_review: f.needs_midwife_review,
        })),
        verification_shown: triage.needs_verification_items
          .slice(0, displayLimit)
          .map((v) => ({
            child_alias: v.child_alias,
            rt_rw: v.rt_rw,
            issue_codes: v.issue_codes,
            reasons: v.reasons,
          })),
      };
      steps.push({
        name,
        input: {
          period,
          min_priority: numArg(args.min_priority),
          limit,
        },
        output: {
          flags: flags.length,
          needs_visit: triage.needs_visit,
          needs_verification: triage.needs_verification,
          shown: view.length,
          capacity_per_kader: capacity.summary.capacity_per_kader,
          active_count: capacity.summary.active_count,
          waitlist_count: capacity.summary.waitlist_count,
          assumption: capacity.summary.assumption,
        },
      });
      break;
    }
    case "get_child_history": {
      const ref = typeof args.child_alias === "string" ? args.child_alias : "";
      const history = getChildHistory(ds, ref, period);
      result = history;
      steps.push({
        name,
        input: { child_alias: history.child_alias, period },
        output: {
          child_alias: history.child_alias,
          rt_rw: history.rt_rw,
          measurements: history.measurements_total,
          missed_immunizations: history.immunizations.missed.length,
          priority_score: history.scan?.priority_score ?? 0,
        },
      });
      break;
    }
    case "get_coverage_by_rt": {
      const rows = getCoverageByRt(ds, period);
      result = rows;
      steps.push({
        name,
        input: { period },
        output: {
          rt_count: rows.length,
          flagged_total: rows.reduce((s, r) => s + r.flagged_children, 0),
        },
      });
      break;
    }
    case "get_kader_workload": {
      const rows = getKaderWorkload(ds);
      result = rows;
      steps.push({
        name,
        input: {},
        output: {
          kaders: rows.length,
          assignments: rows.reduce((s, r) => s + r.rt_rw_list.length, 0),
        },
      });
      break;
    }
    case "draft_household_brief": {
      const ref = typeof args.child_alias === "string" ? args.child_alias : "";
      const brief = draftHouseholdBrief(ds, ref, period);
      result = brief;
      steps.push({
        name,
        input: { child_alias: brief.child_alias, period },
        output: {
          child_alias: brief.child_alias,
          rt_rw: brief.rt_rw,
          reasons: brief.reasons.length,
          priority_score: brief.priority_score,
        },
      });
      break;
    }
    case "propose_home_visit_queue": {
      const proposal = proposeHomeVisitQueue(ds, args, period);
      result = proposal;
      steps.push({
        name,
        input: {
          period,
          proposed: Array.isArray(args.items) ? args.items.length : 0,
          child_aliases: proposal.queue.map((i) => i.child_alias).join(","),
        },
        output: {
          period: proposal.period,
          accepted: proposal.queue.length,
          rejected: proposal.rejected.length,
          status: proposal.status,
        },
      });
      break;
    }
    case "draft_reminder_message": {
      const outcome = draftReminderMessage(ds, args, period);
      const reason =
        typeof args.follow_up_reason === "string"
          ? args.follow_up_reason
          : null;
      if (outcome.ok) {
        reminderDraft = outcome.draft;
        result = outcome.draft;
        steps.push({
          name,
          input: {
            child_alias: outcome.draft.child_alias,
            period,
            follow_up_reason: outcome.draft.follow_up_reason,
          },
          output: {
            child_alias: outcome.draft.child_alias,
            follow_up_reason: outcome.draft.follow_up_reason,
            status: outcome.draft.status,
          },
        });
      } else {
        result = {
          status: "DRAFT_REJECTED",
          rejection: outcome.rejection,
        };
        steps.push({
          name,
          input: {
            child_alias:
              typeof args.child_alias === "string"
                ? args.child_alias.slice(0, 80)
                : "",
            period,
            follow_up_reason: reason,
          },
          output: {
            status: "DRAFT_REJECTED",
            code: outcome.rejection.code,
          },
        });
      }
      break;
    }
    default:
      result = {
        error: `Tool tidak dikenal: ${rawName}. Tool yang tersedia: ${AGENT_TOOLS.map((t: any) => t.function.name).join(", ")}`,
      };
  }

  return { result, summary, flags, reminderDraft };
}
