import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/**
 * Skenario integrasi regresi P0: UJI-01 (pindai ulang tidak meng-yatimkan
 * keputusan & tugas terkirim) dan UJI-02 (impor tidak menimpa edit manual
 * bidan). Subprocess dengan DATABASE_PATH temp — pola tests/importFix.
 */
describe("rescan carry-over + provenans manual (subprocess DB temp)", () => {
  test("pindai ulang mempertahankan keputusan; impor ulang tidak menimpa manual", () => {
    const dir = mkdtempSync(join(tmpdir(), "sigap-p0-"));
    const dbPath = join(dir, "app.db");
    try {
      const script = join(import.meta.dir, "helpers", "p0Scenario.ts");
      const res = spawnSync(process.execPath, [script], {
        cwd: join(import.meta.dir, ".."),
        env: {
          ...process.env,
          DATABASE_PATH: dbPath,
          WHATSAPP_PROVIDER: "simulated",
          LLM_API_KEY: "",
        },
        encoding: "utf8",
        timeout: 120_000,
      });
      expect(res.status, `${res.stderr}\n${res.stdout}`).toBe(0);
      expect(res.stdout).toContain("SCENARIO-OK");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 180_000);
});
