import type { ScanFlag } from "../../../shared/types";
import type { ScanSummary, ToolStepRecord } from "../agentService";
import {
  AGENT_TOOLS,
  computeSkdnTool,
  draftHouseholdBrief,
  getChildHistory,
  getCoverageByRt,
  getKaderWorkload,
  getRegisterOverview,
  scanAll,
  scanView,
  type AgentToolDataset,
} from "../../domain/agentTools";
import { SYSTEM_PROMPT } from "./prompt";

export interface ToolLoopResult {
  summary: ScanSummary;
  flags: ScanFlag[];
  steps: ToolStepRecord[];
  narrative: string | null;
  iterations: number;
}

/** Chat terstruktur OpenAI-compatible: terima messages, kembalikan JSON respons mentah. */
export type ChatFn = (messages: unknown[]) => Promise<any>;

function normalizeToolCalls(msg: any): any[] {
  if (Array.isArray(msg?.tool_calls) && msg.tool_calls.length > 0)
    return msg.tool_calls;
  // Gateway lama yang masih memakai function_call tunggal (format legacy OpenAI).
  if (msg?.function_call?.name) {
    return [
      {
        id: "legacy-function-call",
        type: "function",
        function: {
          name: msg.function_call.name,
          arguments: msg.function_call.arguments ?? "{}",
        },
      },
    ];
  }
  return [];
}

function sanitizeNarrative(
  text: string | null,
  ds: AgentToolDataset,
): string | null {
  if (!text) return null;
  let out = text;
  const aliases = ds.children
    .map((c) => c.child_alias)
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  if (aliases.length > 0) {
    const alt = aliases
      .map((a) => a.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
      .join("|");
    // Daftar alias berurutan "(BAL-001, BAL-002)" → satu frasa, bukan pengulangan kata.
    out = out.replace(
      new RegExp(`\\((?:${alt})(?:\\s*,\\s*(?:${alt}))+\\)`, "gi"),
      "(beberapa balita terflag)",
    );
    out = out.replace(new RegExp(alt, "gi"), "balita terflag");
  }
  return out.trim().slice(0, 2000) || null;
}

function numArg(v: unknown): number | undefined {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : undefined;
}

interface ToolDispatchContext {
  dataset: AgentToolDataset;
  period: string;
  steps: ToolStepRecord[];
}

interface ToolDispatchOutcome {
  result: unknown;
  summary?: ScanSummary;
  flags?: ScanFlag[];
}

/**
 * Eksekusi satu tool call dan catat langkahnya. Hasil kanonis tool inti
 * (SKDN/scan) ikut dikembalikan supaya loop yang menyimpannya; error
 * eksekusi dilempar ke caller untuk diteruskan balik ke model.
 */
function executeAgentTool(
  name: string,
  rawName: string,
  args: Record<string, unknown>,
  ctx: ToolDispatchContext,
): ToolDispatchOutcome {
  const { dataset: ds, period, steps } = ctx;
  let result: unknown;
  let summary: ScanSummary | undefined;
  let flags: ScanFlag[] | undefined;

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
      flags = scanAll(ds, period); // kanonis: scan penuh, tak peduli saringan model
      const view = scanView(flags, {
        minPriority: numArg(args.min_priority),
        limit: numArg(args.limit),
      });
      result = {
        period,
        total_flagged: flags.length,
        shown: view.map((f) => ({
          child_alias:
            ds.children.find((c) => c.id === f.child_id)?.child_alias ??
            f.child_alias,
          codes: f.codes,
          reasons: f.reasons,
          priority_score: f.priority_score,
          needs_midwife_review: f.needs_midwife_review,
        })),
      };
      steps.push({
        name,
        input: {
          period,
          min_priority: numArg(args.min_priority),
          limit: numArg(args.limit),
        },
        output: { flags: flags.length, shown: view.length },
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
    default:
      result = {
        error: `Tool tidak dikenal: ${rawName}. Tool yang tersedia: ${AGENT_TOOLS.map((t: any) => t.function.name).join(", ")}`,
      };
  }

  return { result, summary, flags };
}

/**
 * Loop tool-calling murni (tanpa DB): dataset masuk, hasil kanonis +
 * jejak langkah + narasi keluar. Diekspor agar bisa diuji dengan chat
 * palsu terprogram tanpa memanggil provider sungguhan.
 */
export async function runAgentToolLoop(opts: {
  dataset: AgentToolDataset;
  period: string;
  callChat: ChatFn;
  modelLabel?: string;
  maxIterations?: number;
}): Promise<ToolLoopResult> {
  const { dataset: ds, period } = opts;
  const maxIterations = opts.maxIterations ?? 8;

  let summary: ScanSummary | null = null;
  let flags: ScanFlag[] | null = null;
  let narrative: string | null = null;
  const steps: ToolStepRecord[] = [
    {
      name: "import_source_exports",
      output: {
        children: ds.children.length,
        measurements: ds.measurements.length,
        immunizations: ds.immunizations.length,
      },
    },
  ];

  const messages: any[] = [
    { role: "system", content: SYSTEM_PROMPT },
    {
      role: "user",
      content: `Jalankan pindaian tindak lanjut untuk periode ${period}. Register tersedia: ${ds.children.length} balita, ${ds.measurements.length} catatan timbang, ${ds.immunizations.length} catatan imunisasi. Mulai dari orientasi, lalu panggil tools sesuai alur kerja agen.`,
    },
  ];

  let iterations = 0;
  for (let i = 0; i < maxIterations; i++) {
    iterations++;
    const data = await opts.callChat(messages);
    const msg = data?.choices?.[0]?.message;
    if (!msg) throw new Error("Respons LLM tidak berisi choices[0].message");
    messages.push(msg);

    const toolCalls = normalizeToolCalls(msg);
    if (toolCalls.length === 0) {
      // Model mau selesai: wajib sudah menjalankan dua tool inti.
      const missing = [
        ...(!summary ? ["compute_skdn"] : []),
        ...(!flags ? ["scan_missing_services"] : []),
      ];
      if (missing.length > 0) {
        messages.push({
          role: "user",
          content: `Kamu belum memanggil tool wajib: ${missing.join(", ")}. Panggil tool tersebut sekarang sebelum menyimpulkan.`,
        });
        continue;
      }
      narrative = typeof msg.content === "string" ? msg.content : null;
      break;
    }

    for (const tc of toolCalls) {
      const rawName: string = tc?.function?.name ?? "";
      const name = rawName === "compute_skn" ? "compute_skdn" : rawName; // alias ejaan lama
      let args: Record<string, unknown> = {};
      try {
        args = JSON.parse(tc?.function?.arguments ?? "{}");
      } catch {
        args = {};
      }

      let result: unknown;
      try {
        const outcome = executeAgentTool(name, rawName, args, {
          dataset: ds,
          period,
          steps,
        });
        result = outcome.result;
        if (outcome.summary !== undefined) summary = outcome.summary;
        if (outcome.flags !== undefined) flags = outcome.flags;
      } catch (e) {
        // Error eksekusi tool (mis. alias tak ditemukan) dikembalikan ke model, bukan menggugurkan run.
        result = { error: e instanceof Error ? e.message : String(e) };
        if (name === "get_child_history" || name === "draft_household_brief") {
          steps.push({
            name,
            input: {
              child_alias:
                typeof args.child_alias === "string" ? args.child_alias : "",
              period,
            },
            output: { error: (result as { error: string }).error },
          });
        }
      }
      messages.push({
        role: "tool",
        tool_call_id: tc.id ?? `call-${iterations}`,
        content: JSON.stringify(result).slice(0, 12_000),
      });
    }
  }

  if (!summary || !flags) {
    throw new Error(
      "LLM selesai tanpa menjalankan tool inti compute_skdn/scan_missing_services",
    );
  }

  steps.push({
    name: "llm_orchestration",
    output: {
      model: opts.modelLabel ?? "unknown",
      iterations,
      tool_calls: steps.length,
    },
  });
  return {
    summary,
    flags,
    steps,
    narrative: sanitizeNarrative(narrative, ds),
    iterations,
  };
}
