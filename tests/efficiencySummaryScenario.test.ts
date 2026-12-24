import { describe, expect, test } from "bun:test";
import { runScenario } from "./helpers/runScenario";

/**
 * Regresi UNIDA-534 (subprocess DB temp): ringkasan efisiensi identik pada
 * fallback dan LLM, konsisten dengan capacity_queue di /summary, dan memuat
 * asumsi serta label simulasi tanpa PII.
 */
describe("ringkasan efisiensi transparan (integrasi DB temp)", () => {
  test("fallback dan LLM identik, angka dapat ditelusur, dan label simulasi tampil", () => {
    const res = runScenario("efficiencySummaryScenario.ts", {
      WHATSAPP_PROVIDER: "simulated",
      LLM_API_KEY: "",
    });
    expect(res.status, `${res.stderr}\n${res.stdout}`).toBe(0);
    expect(res.stdout).toContain("SCENARIO-OK");
  }, 180_000);
});
