import { listTasksForCycle } from "@server/modules/cycles/repository/cycles";
import { humanPeriod } from "@server/modules/agent/service/agentAsk/context";
import type { BidanAskContext } from "@server/modules/agent/service/agentAsk/context";
import type { AskAnswer } from "@server/modules/agent/service/agentAsk/types";

export function answerBidanKaderWorkload({
  intent,
  cycle,
}: BidanAskContext): AskAnswer {
  const tasks = cycle ? listTasksForCycle(cycle.id) : [];
  if (!cycle || tasks.length === 0) {
    return {
      intent,
      title: "Beban kader",
      lines: ["Belum ada tugas kunjungan pada siklus berjalan."],
      children: [],
    };
  }
  const groups = new Map<
    string,
    { total: number; done: number; esc: number }
  >();
  for (const t of tasks) {
    const label = t.kader_label?.trim() || "Kader";
    const g = groups.get(label) ?? { total: 0, done: 0, esc: 0 };
    g.total++;
    if (t.status === "COMPLETED") g.done++;
    if (t.status === "ESCALATED") g.esc++;
    groups.set(label, g);
  }
  const sorted = [...groups.entries()].sort((a, b) => b[1].total - a[1].total);
  return {
    intent,
    title: `Beban kader — siklus ${humanPeriod(cycle.period_label)}`,
    lines: sorted.map(([label, g]) => {
      const clean = label.replace(/\s*\(sintetis\)\s*/gi, " ").trim();
      return `${clean}: ${g.total} tugas (${g.done} selesai${g.esc ? `, ${g.esc} eskalasi` : ""}, ${g.total - g.done} belum/sedang)`;
    }),
    children: [],
  };
}
