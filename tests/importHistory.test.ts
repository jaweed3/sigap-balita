import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/**
 * Endpoint riwayat impor (GET /api/imports): bidan melihat daftar
 * terbaru dulu; tanpa sesi 401, kader 403. Subprocess DB temp —
 * pola tests/auth.test.ts.
 */
describe("import history (subprocess DB temp)", () => {
  test("daftar impor bidan terbaru dulu, guard peran", () => {
    const dir = mkdtempSync(join(tmpdir(), "sigap-import-history-"));
    const dbPath = join(dir, "app.db");
    try {
      const script = join(
        import.meta.dir,
        "helpers",
        "importHistoryScenario.ts",
      );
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
