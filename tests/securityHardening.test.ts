import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isBlocklistedSeedPassword } from "@server/modules/shared/domain/passwordBlocklist";

/**
 * Regresi hardening Fase 0: blocklist sandi umum + skenario subprocess
 * production (cookie __Host-, token
 * ter-hash di DB, cookie rusak -> 401, demo/reset 404, paksa-ganti sandi).
 */
describe("blocklist sandi umum", () => {
  test("sandi umum ditolak, sandi unik lolos", () => {
    expect(isBlocklistedSeedPassword("Demo1234")).toBe(true);
    expect(isBlocklistedSeedPassword("sigap-bidan-uji-1")).toBe(false);
  });
});

describe("hardening Fase 0 (subprocess DB temp, production)", () => {
  test("cookie sesi __Host-, token ter-hash, demo/reset 404, paksa-ganti", () => {
    const dir = mkdtempSync(join(tmpdir(), "sigap-sec-"));
    const dbPath = join(dir, "app.db");
    try {
      const script = join(import.meta.dir, "helpers", "securityScenario.ts");
      const res = spawnSync(process.execPath, [script], {
        cwd: join(import.meta.dir, ".."),
        env: {
          ...process.env,
          DATABASE_PATH: dbPath,
          NODE_ENV: "production",
          WHATSAPP_PROVIDER: "simulated",
          LLM_API_KEY: "",
          STT_PROVIDER: "none",
          ENABLE_DEMO_RESET: "",
          TEST_BIDAN_PASSWORD: `uji-${randomUUID()}`,
          TEST_KADER1_PASSWORD: `uji-${randomUUID()}`,
          TEST_KADER2_PASSWORD: `uji-${randomUUID()}`,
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
