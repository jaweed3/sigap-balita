import { describe, expect, test } from "bun:test";
import { runScenario } from "./helpers/runScenario";

/**
 * Skenario integrasi regresi P0: UJI-01 (pindai ulang tidak
 * meng-yatimkan keputusan & tugas terkirim) dan UJI-02 (impor tidak
 * menimpa edit manual bidan). Subprocess DB temp.
 */
describe("rescan carry-over + provenans manual (subprocess DB temp)", () => {
  test("pindai ulang mempertahankan keputusan; impor ulang tidak menimpa manual", () => {
    const res = runScenario("p0Scenario.ts", {
      WHATSAPP_PROVIDER: "simulated",
      LLM_API_KEY: "",
    });
    expect(res.status, `${res.stderr}\n${res.stdout}`).toBe(0);
    expect(res.stdout).toContain("SCENARIO-OK");
  }, 180_000);
});
