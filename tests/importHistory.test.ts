import { describe, expect, test } from "bun:test";
import { runScenario } from "./helpers/runScenario";

/**
 * Endpoint riwayat impor (GET /api/imports): bidan melihat daftar
 * terbaru dulu; tanpa sesi 401, kader 403. Subprocess DB temp.
 */
describe("import history (subprocess DB temp)", () => {
  test("daftar impor bidan terbaru dulu, guard peran", () => {
    const res = runScenario("importHistoryScenario.ts", {
      WHATSAPP_PROVIDER: "simulated",
      LLM_API_KEY: "",
    });
    expect(res.status, `${res.stderr}\n${res.stdout}`).toBe(0);
    expect(res.stdout).toContain("SCENARIO-OK");
  }, 180_000);
});
