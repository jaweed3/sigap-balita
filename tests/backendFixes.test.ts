import { describe, expect, test } from "bun:test";
import { runScenario } from "./helpers/runScenario";

/**
 * Regresi backend audit Linear SigapBalita (UNIDA-495 dst): skenario
 * integrasi subprocess DB temp dengan provider Baileys aktif.
 */
describe("backend fixes (subprocess DB temp)", () => {
  test("UNIDA-495 demo tidak mengendalikan WA asli", () => {
    const res = runScenario("backendFixScenario.ts", {
      WHATSAPP_PROVIDER: "baileys",
      LLM_API_KEY: "",
      STT_PROVIDER: "none",
      BAILEYS_AUTH_DIR: "data/baileys-auth-uji-tidak-ada",
    });
    expect(res.status, `${res.stderr}\n${res.stdout}`).toBe(0);
    expect(res.stdout).toContain("SCENARIO-OK");
  }, 180_000);
});
