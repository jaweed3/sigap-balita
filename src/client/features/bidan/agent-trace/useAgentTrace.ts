import { createSignal } from "solid-js";
import { bidanApi, type AgentTrace, type ImportRunDetail } from "@client/api";

/** Muat jejak agen dan status impor terakhir untuk halaman Pindaian Agen. */
export function useAgentTrace() {
  const [trace, setTrace] = createSignal<AgentTrace>({
    agentRun: null,
    toolCalls: [],
  });
  const [latestImport, setLatestImport] = createSignal<
    ImportRunDetail | null | undefined
  >(undefined);

  async function reloadTrace() {
    try {
      const t = await bidanApi.agentTrace();
      setTrace({ agentRun: t.agentRun ?? null, toolCalls: t.toolCalls ?? [] });
    } catch {
      setTrace({ agentRun: null, toolCalls: [] });
    }
  }

  async function reloadLatestImport() {
    try {
      const d = (await bidanApi.latestImport()).importRun;
      setLatestImport(d);
    } catch {
      setLatestImport(null);
    }
  }

  return { trace, latestImport, reloadTrace, reloadLatestImport };
}
