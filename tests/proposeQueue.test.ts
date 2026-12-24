import { describe, expect, test } from "bun:test";
import { runScenario } from "./helpers/runScenario";

/**
 * Regresi UNIDA-529 (subprocess DB temp): tool propose_home_visit_queue
 * terlihat di jejak, menghasilkan antrean pending tanpa dispatch/pesan,
 * dan tidak mengubah antrean jalur fallback deterministik.
 */
describe("propose_home_visit_queue (integrasi DB temp)", () => {
  test("usulan tervalidasi, tugas tetap pending, antrean sama seperti fallback", () => {
    const res = runScenario("proposeQueueScenario.ts", {
      WHATSAPP_PROVIDER: "simulated",
      LLM_API_KEY: "",
    });
    expect(res.status, `${res.stderr}\n${res.stdout}`).toBe(0);
    expect(res.stdout).toContain("SCENARIO-OK");
  }, 180_000);
});
