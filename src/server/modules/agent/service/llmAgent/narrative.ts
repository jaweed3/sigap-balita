import type { AgentToolDataset } from "@server/modules/agent/domain/agentTools/definitions";

export function normalizeToolCalls(msg: any): any[] {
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

export function sanitizeNarrative(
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

export function numArg(v: unknown): number | undefined {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : undefined;
}
