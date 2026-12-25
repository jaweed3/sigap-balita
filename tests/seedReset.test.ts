import { describe, expect, test } from "bun:test";
import { runScenario } from "./helpers/runScenario";

/**
 * UNIDA-501: data demo live pernah 49 anak vs klaim 48. Reset/seed harus
 * deterministik (drift hilang) dan idempoten, selalu kembali ke 48 anak
 * kanonis sample-data. Subprocess DB temp, demo live tidak tersentuh.
 */
describe("resetAndSeed deterministik (subprocess DB temp)", () => {
  test("drift 49 anak hilang sesudah reset, reset ulang tetap 48", () => {
    const res = runScenario("seedResetScenario.ts");
    expect(res.status, `${res.stderr}\n${res.stdout}`).toBe(0);
    expect(res.stdout).toContain("SCENARIO-OK");
  }, 180_000);
});
