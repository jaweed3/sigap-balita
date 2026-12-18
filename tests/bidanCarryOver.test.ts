import { describe, expect, test } from "bun:test";
import { runScenario } from "./helpers/runScenario";

/**
 * Regresi: setelah "Pindai ulang", tugas aktif siklus lama dan outcome-nya
 * tetap terlihat oleh bidan (antrean + evaluasi) sampai siklus ditutup.
 * Subprocess DB temp.
 */
describe("visibilitas bidan lintas siklus (subprocess DB temp)", () => {
  test("tugas aktif & outcome siklus lama bertahan setelah pindai ulang", () => {
    const res = runScenario("bidanCarryOverScenario.ts", {
      WHATSAPP_PROVIDER: "simulated",
      LLM_API_KEY: "",
    });
    expect(res.status, `${res.stderr}\n${res.stdout}`).toBe(0);
    expect(res.stdout).toContain("SCENARIO-OK");
  }, 180_000);
});
