import { describe, expect, test } from "bun:test";
import { runScenario } from "./helpers/runScenario";

/**
 * Replay `start` dari antrean luring harus idempoten: server tidak
 * boleh membalas 409 hanya karena respons pertama tidak sampai ke
 * perangkat. Subprocess DB temp.
 */
describe("start kunjungan idempoten (subprocess DB temp)", () => {
  test("dua start berurutan tetap IN_PROGRESS", () => {
    const res = runScenario("kaderStartScenario.ts", {
      WHATSAPP_PROVIDER: "simulated",
      LLM_API_KEY: "",
    });
    expect(res.status, `${res.stderr}\n${res.stdout}`).toBe(0);
    expect(res.stdout).toContain("SCENARIO-OK");
  }, 180_000);
});
