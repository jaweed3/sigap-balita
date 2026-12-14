import { describe, expect, test } from "bun:test";
import { runScenario } from "./helpers/runScenario";

/**
 * Skenario integrasi impor duplikat-ramah + perbaikan baris. Subprocess
 * DB temp (helper: tests/helpers/runScenario.ts).
 */
describe("importBundle + fixImportRow (subprocess DB temp)", () => {
  test("impor ulang identik tidak ditolak; baris ditolak bisa diperbaiki; impor terblokir ter-unblock", () => {
    const res = runScenario("importScenario.ts");
    expect(res.status, `${res.stderr}\n${res.stdout}`).toBe(0);
    expect(res.stdout).toContain("SCENARIO-OK");
  }, 180_000);
});
