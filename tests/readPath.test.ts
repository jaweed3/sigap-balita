import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/**
 * Regresi read-path: kompresi + ETag/304, DTO list ramping vs detail
 * penuh, dan pecahan /summary (agent-trace/audit-trail/messages).
 * Subprocess DB temp — pola tests/p0Scenario.test.ts.
 */
describe("read-path (subprocess DB temp)", () => {
  test("kompresi, ETag, list ramping, detail, dan pecahan summary", () => {
    const dir = mkdtempSync(join(tmpdir(), "sigap-readpath-"));
    const dbPath = join(dir, "app.db");
    try {
      const script = join(import.meta.dir, "helpers", "readPathScenario.ts");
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
