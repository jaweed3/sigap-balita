import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/**
 * Skenario integrasi impor duplikat-ramah + perbaikan baris berjalan sebagai
 * subprocess dengan DATABASE_PATH temp agar tidak menyentuh DB demo dan tidak
 * mencemari registry modul proses test ini.
 */
describe("importBundle + fixImportRow (subprocess DB temp)", () => {
  test("impor ulang identik tidak ditolak; baris ditolak bisa diperbaiki; impor terblokir ter-unblock", () => {
    // Badan test di bawah; timeout generous karena seed+subprocess > limit default.
    const dir = mkdtempSync(join(tmpdir(), "sigap-import-fix-"));
    const dbPath = join(dir, "app.db");
    try {
      const script = join(import.meta.dir, "helpers", "importScenario.ts");
      const res = spawnSync(process.execPath, [script], {
        cwd: join(import.meta.dir, ".."),
        env: { ...process.env, DATABASE_PATH: dbPath },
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
