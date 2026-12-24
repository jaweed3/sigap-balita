import { describe, expect, test } from "bun:test";
import { runScenario } from "./helpers/runScenario";

/**
 * Regresi UNIDA-533 (subprocess DB temp): pembagian dua jalur identik
 * antara fallback dan LLM, tugas hanya dari jalur kunjungan, dan daftar
 * verifikasi tersedia lewat /api/summary.
 */
describe("triage verifikasi data (integrasi DB temp)", () => {
  test("fallback dan LLM sama, tugas hanya dari jalur kunjungan, verifikasi terlihat bidan", () => {
    const res = runScenario("triageScenario.ts", {
      WHATSAPP_PROVIDER: "simulated",
      LLM_API_KEY: "",
    });
    expect(res.status, `${res.stderr}\n${res.stdout}`).toBe(0);
    expect(res.stdout).toContain("SCENARIO-OK");
  }, 180_000);
});
