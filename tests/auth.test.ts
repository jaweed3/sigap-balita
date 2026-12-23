import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/**
 * Regresi auth: lockout login (429 + Retry-After sesudah 5 kegagalan)
 * dan ganti kata sandi terautentikasi (sesi peminta di-rotate, sesi lain
 * diputus). Subprocess DB temp — pola tests/readPath.test.ts.
 */
describe("auth (subprocess DB temp)", () => {
  test("lockout login dan ganti kata sandi", () => {
    const dir = mkdtempSync(join(tmpdir(), "sigap-auth-"));
    const dbPath = join(dir, "app.db");
    try {
      const script = join(import.meta.dir, "helpers", "authScenario.ts");
      const res = spawnSync(process.execPath, [script], {
        cwd: join(import.meta.dir, ".."),
        env: {
          ...process.env,
          NODE_ENV: "development",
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
