import { describe, expect, test } from "bun:test";
import { runScenario } from "./helpers/runScenario";

/**
 * Regresi read-path: kompresi + ETag/304, DTO list ramping vs detail
 * penuh, dan pecahan /summary (agent-trace/audit-trail/messages).
 * Subprocess DB temp.
 */
describe("read-path (subprocess DB temp)", () => {
  test("kompresi, ETag, list ramping, detail, dan pecahan summary", () => {
    const res = runScenario("readPathScenario.ts", {
      WHATSAPP_PROVIDER: "simulated",
      LLM_API_KEY: "",
    });
    expect(res.status, `${res.stderr}\n${res.stdout}`).toBe(0);
    expect(res.stdout).toContain("SCENARIO-OK");
  }, 180_000);
});
