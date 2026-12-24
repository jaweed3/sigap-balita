import { describe, expect, test } from "bun:test";
import { runScenario } from "./helpers/runScenario";

/**
 * Regresi UNIDA-532 (subprocess DB temp): antrean sadar kapasitas tersimpan,
 * identik antara fallback dan LLM, tampil di /summary, dan menyusun ulang saat
 * kapasitas bidan diubah.
 */
describe("antrean sadar kapasitas (integrasi DB temp)", () => {
  test("kapasitas diterapkan server, LLM sama dengan fallback, dan perubahan kapasitas menyusun ulang", () => {
    const res = runScenario("capacityQueueScenario.ts", {
      WHATSAPP_PROVIDER: "simulated",
      LLM_API_KEY: "",
    });
    expect(res.status, `${res.stderr}\n${res.stdout}`).toBe(0);
    expect(res.stdout).toContain("SCENARIO-OK");
  }, 180_000);
});
