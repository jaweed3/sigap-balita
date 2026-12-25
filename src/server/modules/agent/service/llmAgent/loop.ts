import type { ScanFlag } from "@shared/types";
import type {
  ScanSummary,
  ToolStepRecord,
} from "@server/modules/agent/service/agentService/scanRun";
import type { AgentToolDataset } from "@server/modules/agent/domain/agentTools/definitions";
import type { ReminderDraft } from "@server/modules/agent/domain/agentTools/reminderDraft";
import { SYSTEM_PROMPT } from "@server/modules/agent/service/llmAgent/prompt";
import {
  normalizeToolCalls,
  sanitizeNarrative,
} from "@server/modules/agent/service/llmAgent/narrative";
import { executeAgentTool } from "@server/modules/agent/service/llmAgent/dispatch";
import { scanTriage } from "@server/modules/agent/domain/agentTools/scanning";
import type {
  ChatFn,
  ToolLoopResult,
} from "@server/modules/agent/service/llmAgent/types";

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
  const reminderDrafts: Record<string, ReminderDraft> = {};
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

  const verification = scanTriage(ds, period).needs_verification_items;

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
        if (outcome.reminderDraft) {
          reminderDrafts[outcome.reminderDraft.child_alias] =
            outcome.reminderDraft;
        }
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
        // Batas cukup untuk antrean penuh 50 anak (termasuk daftar tunggu)
        // agar pesan tool tidak pernah terpotong menjadi JSON tidak valid.
        content: JSON.stringify(result).slice(0, 32_000),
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
    verification,
    steps,
    narrative: sanitizeNarrative(narrative, ds),
    iterations,
    reminderDrafts,
  };
}
