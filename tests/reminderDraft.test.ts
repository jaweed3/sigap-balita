import { describe, expect, test } from "bun:test";
import { runScenario } from "./helpers/runScenario";

/**
 * Regresi UNIDA-530 (subprocess DB temp): draf pengingat kanonis tersedia
 * di mode LLM maupun fallback, bidan mengedit/menolak/menyetujui lewat rute
 * terautentikasi ter-scope posyandu, outbox simulasi berlabel jujur, audit
 * tercatat.
 */
describe("draft_reminder_message dan review bidan (integrasi DB temp)", () => {
  test("tool, edit, tolak, setujui, scope, outbox, dan audit berperilaku benar", () => {
    const res = runScenario("reminderDraftScenario.ts", {
      WHATSAPP_PROVIDER: "simulated",
      LLM_API_KEY: "",
    });
    expect(res.status, `${res.stderr}\n${res.stdout}`).toBe(0);
    expect(res.stdout).toContain("SCENARIO-OK");
  }, 180_000);
});
