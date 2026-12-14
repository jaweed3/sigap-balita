/** Warna node flow agen: approval menunggu bidan (amber), sisanya emerald netral. */
export function agentNodeTone(toolName: string): string {
  return toolName === "request_midwife_approval" ? "amber" : "";
}
