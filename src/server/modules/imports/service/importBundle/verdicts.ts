import type {
  BundleContext,
  ImportFileKind,
} from "@server/modules/imports/service/importBundle/types";

export function recordAccepted(
  ctx: BundleContext,
  file: ImportFileKind,
  fileName: string,
  row: number,
  payload: Record<string, string>,
  code: string | null = null,
  message: string | null = null,
): void {
  if (code === "UPDATED") {
    ctx.updatedCount++;
    ctx.files[file].updated++;
  }
  if (code === "UNCHANGED") {
    ctx.unchangedCount++;
    ctx.files[file].unchanged++;
  }
  if (code === "CONFLICT_MANUAL") {
    ctx.conflictCount++;
    ctx.files[file].conflicts++;
  }
  ctx.verdictRows.push({
    file: fileName,
    row,
    payload,
    verdict: "ACCEPTED",
    code,
    message,
  });
}

// Duplikat di dalam file yang sama: baris kedua dilewati sebagai DUPLICATE
// (di luar threshold tolak) — datanya sudah masuk lewat baris pertama.
export function recordDuplicate(
  ctx: BundleContext,
  file: ImportFileKind,
  fileName: string,
  row: number,
  payload: Record<string, string>,
  code: string,
  message: string,
): void {
  ctx.files[file].duplicates++;
  ctx.verdictRows.push({
    file: fileName,
    row,
    payload,
    verdict: "DUPLICATE",
    code,
    message,
  });
}

export function recordRejected(
  ctx: BundleContext,
  file: ImportFileKind,
  fileName: string,
  row: number,
  payload: Record<string, string>,
  code: string,
  message: string,
): void {
  ctx.files[file].rejected++;
  ctx.errors.push({ file: fileName, row, payload, code, message });
  ctx.verdictRows.push({
    file: fileName,
    row,
    payload,
    verdict: "REJECTED",
    code,
    message,
  });
}
