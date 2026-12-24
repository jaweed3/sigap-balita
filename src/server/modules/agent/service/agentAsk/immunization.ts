import type {
  BidanAskContext,
  KaderAskContext,
} from "@server/modules/agent/service/agentAsk/context";
import type { AskAnswer } from "@server/modules/agent/service/agentAsk/types";

export function answerBidanImmunization({
  intent,
  children,
  immByChild,
  dtoFor,
}: BidanAskContext): AskAnswer {
  const withMissed = children
    .map((c) => ({
      c,
      missed: (immByChild.get(c.id) ?? [])
        .filter((i) => i.dose_status === "MISSED")
        .map((i) => i.antigen),
    }))
    .filter((x) => x.missed.length > 0);
  if (withMissed.length === 0) {
    return {
      intent,
      title: "Imunisasi tertinggal",
      lines: ["Tidak ada imunisasi tertinggal menurut catatan."],
      children: [],
    };
  }
  return {
    intent,
    title: `${withMissed.length} balita ada imunisasi tertinggal`,
    lines: [
      ...(withMissed.length > 5
        ? [
            `Diurutkan dari prioritas tertinggi — lihat lengkapnya di halaman Vaksinasi.`,
          ]
        : []),
    ],
    children: withMissed
      .slice(0, 12)
      .map((x) => {
        const d = dtoFor(x.c.id);
        return d
          ? { ...d, ask_hint: `${x.missed.join(", ")} tertinggal` }
          : null;
      })
      .filter(Boolean),
  };
}

export function answerKaderImmunization({
  intent,
  kaderChildren,
}: KaderAskContext): AskAnswer {
  const withMissed = kaderChildren.filter(
    (c) => (c.immunization_counts?.missed ?? 0) > 0,
  );
  if (withMissed.length === 0) {
    return {
      intent,
      title: "Imunisasi tertinggal",
      lines: ["Tidak ada imunisasi tertinggal di wilayahmu menurut catatan."],
      children: [],
    };
  }
  return {
    intent,
    title: `${withMissed.length} balita di wilayahmu ada imunisasi tertinggal`,
    lines: [
      ...(withMissed.length > 5
        ? [`Diurutkan dari prioritas tertinggi di wilayahmu.`]
        : []),
    ],
    children: withMissed.slice(0, 12).map((c) => ({
      ...c,
      ask_hint: `${c.immunization_counts.missed} imunisasi terlewat`,
    })),
  };
}
