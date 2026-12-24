import { assembleScanTriage } from "@server/modules/agent/domain/triage";
import type { ScanFlag, ScanTriage } from "@shared/types";
import type {
  AgentChild,
  AgentToolDataset,
} from "@server/modules/agent/domain/agentTools/definitions";

/** Hasil scan kanonis dua jalur: perlu kunjungan dan perlu verifikasi data. */
export function scanTriage(ds: AgentToolDataset, period: string): ScanTriage {
  return assembleScanTriage({
    children: ds.children,
    measurements: ds.measurements,
    immunizations: ds.immunizations,
    period,
    weights: ds.scanConfig?.weights,
    absentMonthsTrigger: ds.scanConfig?.absentMonthsTrigger,
  });
}

/** Flag kanonis jalur kunjungan (disimpan server); tampilan ke model boleh disaring. */
export function scanAll(ds: AgentToolDataset, period: string): ScanFlag[] {
  return scanTriage(ds, period).needs_visit_flags;
}

/** Batas tampilan yang sama untuk jalur kunjungan maupun verifikasi. */
export function clampViewLimit(limit?: number): number {
  return Number.isFinite(limit)
    ? Math.min(50, Math.max(1, Math.floor(limit ?? 30)))
    : 30;
}

export function scanView(
  flags: ScanFlag[],
  opts: { minPriority?: number; limit?: number },
) {
  const min = Number.isFinite(opts.minPriority)
    ? Math.min(100, Math.max(0, opts.minPriority ?? 0))
    : 0;
  return flags
    .filter((f) => f.priority_score >= min)
    .slice(0, clampViewLimit(opts.limit));
}

export function resolveChild(ds: AgentToolDataset, ref: string): AgentChild {
  const q = ref.trim().toLowerCase();
  const child = ds.children.find(
    (c) =>
      c.id.toLowerCase() === q ||
      c.child_alias.toLowerCase() === q ||
      (c.child_name ?? "").toLowerCase() === q,
  );
  if (!child)
    throw new Error(
      `Balita dengan referensi ${JSON.stringify(ref)} tidak ditemukan di register`,
    );
  return child;
}

export function ageMonthsAt(dob: string, period: string): number {
  const b = new Date(dob + "T00:00:00Z");
  const a = new Date(period + "-28T00:00:00Z");
  let months =
    (a.getUTCFullYear() - b.getUTCFullYear()) * 12 +
    (a.getUTCMonth() - b.getUTCMonth());
  if (a.getUTCDate() < b.getUTCDate()) months--;
  return months;
}
