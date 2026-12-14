import { readdirSync } from "node:fs";
import { join, relative } from "node:path";

/**
 * Gagal bila ada dua file dalam satu folder yang namanya hanya berbeda
 * kapitalisasi — persisnya: nama file utuh yang sama setelah di-lowercase,
 * atau (khusus .ts/.tsx) stem yang sama setelah di-lowercase dengan ekstensi
 * berbeda. Di filesystem case-insensitive (macOS/Windows) pasangan seperti
 * `validationTable.ts` + `ValidationTable.tsx` membuat import ambigu:
 * bundler memilih file yang salah dan build production gagal, sementara
 * CI Linux yang case-sensitive tidak pernah melihatnya.
 * Pakai: bun scripts/check-casing.ts
 */

const root = join(import.meta.dir, "..");
const SKIP_DIRS = new Set([
  ".git",
  "node_modules",
  "dist",
  "data",
  ".opencode",
]);

const offenders: string[] = [];
let checked = 0;

function checkDir(dir: string): void {
  const entries = readdirSync(dir, { withFileTypes: true });
  const byFullName = new Map<string, string>();
  const byStem = new Map<string, string>();
  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) checkDir(join(dir, entry.name));
      continue;
    }
    if (!entry.isFile()) continue;
    checked += 1;
    const name = entry.name;
    const rel = relative(root, join(dir, name));
    const lowerName = name.toLowerCase();
    const seenFull = byFullName.get(lowerName);
    if (seenFull && seenFull !== name) {
      offenders.push(
        `${rel}  <->  ${seenFull} (nama file sama, beda kapitalisasi)`,
      );
    } else {
      byFullName.set(lowerName, name);
    }
    if (/\.tsx?$/i.test(name)) {
      const stem = name.replace(/\.tsx?$/i, "").toLowerCase();
      const seenStem = byStem.get(stem);
      if (seenStem && seenStem !== name) {
        offenders.push(
          `${rel}  <->  ${seenStem} (stem .ts/.tsx sama, beda kapitalisasi/ekstensi)`,
        );
      } else {
        byStem.set(stem, name);
      }
    }
  }
}

checkDir(root);
for (const line of offenders) process.stderr.write(`${line}\n`);
process.stdout.write(`checked=${checked} offenders=${offenders.length}\n`);
if (offenders.length > 0) process.exit(1);
