import { computeSKDN } from "@server/modules/agent/domain/scan";
import type { AgentToolDataset } from "@server/modules/agent/domain/agentTools/definitions";

export function getRegisterOverview(ds: AgentToolDataset, period: string) {
  const periods = [
    ...new Set(ds.measurements.map((m) => m.period_label)),
  ].sort();
  const rtCounts = new Map<string, number>();
  for (const c of ds.children)
    rtCounts.set(c.rt_rw, (rtCounts.get(c.rt_rw) ?? 0) + 1);
  return {
    period,
    children_total: ds.children.length,
    children_active: ds.children.filter((c) => c.status === "ACTIVE").length,
    has_kia_book_count: ds.children.filter(
      (c) => Number(c.has_kia_book ?? 0) === 1,
    ).length,
    measurements_total: ds.measurements.length,
    immunizations_total: ds.immunizations.length,
    periods_available: periods,
    current_period_has_measurements: periods.includes(period),
    rt_list: [...rtCounts.entries()]
      .map(([rt_rw, children]) => ({ rt_rw, children }))
      .sort((a, b) => a.rt_rw.localeCompare(b.rt_rw)),
  };
}

export function computeSkdnTool(ds: AgentToolDataset, period: string) {
  return computeSKDN({
    children: ds.children.map((c) => ({ has_kia_book: c.has_kia_book ?? 0 })),
    measurements: ds.measurements,
    period,
  });
}
