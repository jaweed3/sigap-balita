import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/**
 * Replay `start` dari antrean luring harus idempoten: server tidak boleh
 * membalas 409 hanya karena respons pertama tidak sampai ke perangkat.
 */
describe("start kunjungan idempoten (subprocess DB temp)", () => {
  test("dua start berurutan tetap IN_PROGRESS", () => {
    const dir = mkdtempSync(join(tmpdir(), "sigap-start-"));
    const dbPath = join(dir, "app.db");
    try {
      const script = join(import.meta.dir, "helpers", "kaderStartScenario.ts");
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
