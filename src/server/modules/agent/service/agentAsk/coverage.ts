import type { BidanAskContext } from "@server/modules/agent/service/agentAsk/context";
import type { AskAnswer } from "@server/modules/agent/service/agentAsk/types";

export function answerCoverage({
  intent,
  children,
  visitFlags,
}: BidanAskContext): AskAnswer {
  const flaggedIds = new Set(visitFlags().map((f) => f.child_id));
  const perRt = new Map<string, { n: number; flagged: number }>();
  for (const c of children) {
    const rt = c.rt_rw?.trim() || "RT belum tercatat";
    const g = perRt.get(rt) ?? { n: 0, flagged: 0 };
    g.n++;
    if (flaggedIds.has(c.id)) g.flagged++;
    perRt.set(rt, g);
  }
  return {
    intent,
    title: "Cakupan per RT",
    lines: [...perRt.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([rt, g]) => `${rt}: ${g.n} balita · ${g.flagged} perlu kunjungan`),
    children: [],
  };
}
