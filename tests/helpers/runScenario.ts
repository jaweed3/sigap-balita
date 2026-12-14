import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/**
 * Jalankan skenario integrasi sebagai subprocess dengan DATABASE_PATH
 * temp: DB demo tidak tersentuh dan registry modul proses test tidak
 * tercemar state skenario. Folder temp selalu dibersihkan.
 */
export function runScenario(
  scriptName: string,
  envExtra: Record<string, string> = {},
) {
  const dir = mkdtempSync(join(tmpdir(), "sigap-scenario-"));
  try {
    return spawnSync(process.execPath, [join(import.meta.dir, scriptName)], {
      cwd: join(import.meta.dir, "..", ".."),
      env: {
        ...process.env,
        DATABASE_PATH: join(dir, "app.db"),
        ...envExtra,
      },
      encoding: "utf8",
      timeout: 120_000,
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
