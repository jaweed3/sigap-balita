import { computeSKDN } from "@server/modules/agent/domain/scan";
import { humanPeriod } from "@server/modules/agent/service/agentAsk/context";
import type {
  BidanAskContext,
  KaderAskContext,
} from "@server/modules/agent/service/agentAsk/context";
import type { AskAnswer } from "@server/modules/agent/service/agentAsk/types";

export function answerBidanHelp({
  intent,
  examples,
}: BidanAskContext): AskAnswer {
  return {
    intent,
    title: "Bisa saya bantu ini",
    lines: [
      "Saya menjawab dari data posyandu yang sudah diimpor. Coba tanyakan:",
      ...examples(),
      "Sebut nama balita untuk info anak itu, misalnya “Berat Citra berapa?”",
    ],
    children: [],
  };
}

export function answerSkdn({
  intent,
  period,
  children,
  measurements,
}: BidanAskContext): AskAnswer {
  if (!period) {
    return {
      intent,
      title: "SKDN",
      lines: [
        "Belum ada data periode yang diimpor, jadi SKDN belum bisa dihitung.",
      ],
      children: [],
    };
  }
  const s = computeSKDN({ children, measurements, period });
  const pct = (v: number | null) => (v === null ? "—" : `${v}%`);
  return {
    intent,
    title: `SKDN ${humanPeriod(period)}`,
    lines: [
      `S — sasaran balita: ${s.S} anak`,
      `K — punya Buku KIA: ${s.K} anak`,
      `D — ditimbang pada ${humanPeriod(period)}: ${s.D} anak (${pct(s.dPerS)} dari sasaran)`,
      `N — berat naik dari penimbangan sebelumnya: ${s.N} anak (${pct(s.nPerD)} dari yang ditimbang)`,
    ],
    children: [],
  };
}

export function answerBidanFallback({ examples }: BidanAskContext): AskAnswer {
  return {
    intent: "fallback",
    title: "Saya belum bisa menjawab itu",
    lines: [
      "Maaf, saya hanya bisa menjawab dari data posyandu yang sudah diimpor.",
      "Coba tanyakan:",
      ...examples(),
    ],
    children: [],
  };
}

export function answerKaderHelp({
  intent,
  kaderExamples,
}: KaderAskContext): AskAnswer {
  return {
    intent,
    title: "Bisa saya bantu ini",
    lines: [
      "Saya menjawab dari tugas dan wilayahmu. Coba tanyakan:",
      ...kaderExamples(),
    ],
    children: [],
  };
}

export function answerKaderBidanOnly({ intent }: KaderAskContext): AskAnswer {
  return {
    intent,
    title: "Untuk Bu Bidan",
    lines: [
      "Angka dan beban posyandu saya jawabkan untuk Bu Bidan ya.",
      "Tugasmu sendiri bisa kamu tanyakan, misalnya: “Tugas saya hari ini apa?”",
    ],
    children: [],
  };
}

export function answerKaderFallback({
  kaderExamples,
}: KaderAskContext): AskAnswer {
  return {
    intent: "fallback",
    title: "Saya belum bisa menjawab itu",
    lines: [
      "Maaf, saya hanya bisa menjawab dari tugas dan wilayahmu.",
      "Coba tanyakan:",
      ...kaderExamples(),
    ],
    children: [],
  };
}
