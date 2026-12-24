import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  isBlocklistedSeedPassword,
  resolveSeedPasswords,
} from "@server/modules/demo/service/demoPassword";

/**
 * Regresi hardening Fase 0: sandi seed per-akun (unik, tervalidasi di
 * production) + skenario subprocess production (cookie __Host-, token
 * ter-hash di DB, cookie rusak -> 401, demo/reset 404, paksa-ganti sandi).
 */
describe("resolveSeedPasswords", () => {
  test("production tanpa env: tiga sandi generate yang berbeda", () => {
    const generated = [
      "gen-bidan-000000001",
      "gen-kader1-00000002",
      "gen-kader2-00000003",
    ];
    let i = 0;
    const out = resolveSeedPasswords(
      { NODE_ENV: "production" },
      () => generated[i++]!,
    );
    expect(out.bidan).toEqual({
      password: "gen-bidan-000000001",
      generated: true,
    });
    expect(out.kader1.password).toBe("gen-kader1-00000002");
    expect(out.kader2.password).toBe("gen-kader2-00000003");
    expect(
      new Set([out.bidan.password, out.kader1.password, out.kader2.password])
        .size,
    ).toBe(3);
  });

  test("env per-akun menang atas DEMO_PASSWORD bersama", () => {
    const out = resolveSeedPasswords({
      NODE_ENV: "production",
      BIDAN_PASSWORD: "sigap-bidan-uji-1",
      DEMO_PASSWORD: "shared-kuat-123",
    });
    expect(out.bidan).toEqual({
      password: "sigap-bidan-uji-1",
      generated: false,
    });
    expect(out.kader1.password).toBe("shared-kuat-123");
    expect(out.kader2.password).toBe("shared-kuat-123");
  });

  test("production menolak sandi env pendek dan sandi blocklist", () => {
    expect(() =>
      resolveSeedPasswords({
        NODE_ENV: "production",
        DEMO_PASSWORD: "pendek",
      }),
    ).toThrow(/terlalu pendek/);
    expect(() =>
      resolveSeedPasswords({
        NODE_ENV: "production",
        DEMO_PASSWORD: "demo1234",
      }),
    ).toThrow(/daftar sandi umum/);
    expect(isBlocklistedSeedPassword("Demo1234")).toBe(true);
    expect(isBlocklistedSeedPassword("sigap-bidan-uji-1")).toBe(false);
  });

  test("non-production tanpa env: demo1234 untuk semua akun (demo/CI)", () => {
    const out = resolveSeedPasswords({});
    expect(out.bidan.password).toBe("demo1234");
    expect(out.kader1.password).toBe("demo1234");
    expect(out.kader2.password).toBe("demo1234");
    expect(out.bidan.generated).toBe(false);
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
          DEMO_PASSWORD: "",
          ENABLE_DEMO_RESET: "",
          BIDAN_PASSWORD: "sigap-bidan-uji-1",
          KADER1_PASSWORD: "sigap-kader1-uji-1",
          KADER2_PASSWORD: "sigap-kader2-uji-1",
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
