/** Warna node flow agen: approval menunggu bidan (amber), orkestrasi LLM (violet), sisanya emerald. */
export function agentNodeTone(toolName: string): string {
  return toolName === "request_midwife_approval"
    ? "amber"
    : toolName === "llm_orchestration"
      ? "violet"
      : "";
}
