import type { UserRow } from "@server/modules/users/repository/users";
import { DomainError } from "@server/modules/shared/service/workflowService";
import type { AskAnswer } from "@server/modules/agent/service/agentAsk/types";
import {
  buildBidanAskContext,
  buildKaderAskContext,
} from "@server/modules/agent/service/agentAsk/context";
import {
  answerBidanFallback,
  answerBidanHelp,
  answerKaderBidanOnly,
  answerKaderFallback,
  answerKaderHelp,
  answerSkdn,
} from "@server/modules/agent/service/agentAsk/overview";
import {
  answerKaderVisitList,
  answerBidanVisitList,
} from "@server/modules/agent/service/agentAsk/visitList";
import {
  answerBidanImmunization,
  answerKaderImmunization,
} from "@server/modules/agent/service/agentAsk/immunization";
import {
  answerBidanChild,
  answerKaderChild,
} from "@server/modules/agent/service/agentAsk/childLookup";
import { answerCoverage } from "@server/modules/agent/service/agentAsk/coverage";
import { answerBidanKaderWorkload } from "@server/modules/agent/service/agentAsk/kaderWorkload";

export type { AskAnswer } from "@server/modules/agent/service/agentAsk/types";

/** Sumber data per intent: domain data yang benar-benar dibaca handler
 *  (label jujur untuk jejak langkah "tool" di UI, bukan nama fungsi). */
const SOURCES_BY_INTENT: Record<string, string[]> = {
  skdn: ["SKDN · register + timbangan"],
  "visit-list": ["pindaian kunjungan"],
  immunization: ["imunisasi balita"],
  child: ["riwayat balita"],
  coverage: ["rekap register per RT"],
  "kader-workload": ["tugas kader siklus ini"],
};

function withSources(answer: AskAnswer, intent: string): AskAnswer {
  return { ...answer, sources: SOURCES_BY_INTENT[intent] ?? [] };
}

/**
 * "Tanya ke Melati" — jawaban deterministik dari data posyandu yang
 * sudah ada (tanpa LLM, tanpa efek samping: tidak membuat siklus/run
 * baru seperti POST /agent/run). Intent diklasifikasi domain murni
 * (domain/agentAsk.ts); service ini hanya merakit data & kalimat.
 * DTO balita untuk chip jawaban memakai getChildDetail yang sama
 * dengan modal profil bidan.
 */
export function askMelati(user: UserRow, questionRaw: string): AskAnswer {
  const question = (questionRaw ?? "").trim();
  if (!question) throw new DomainError(400, "Pertanyaan belum diisi.");
  if (user.role === "KADER") return askMelatiKader(user, question);

  const ctx = buildBidanAskContext(user, question);

  switch (ctx.intent) {
    case "help":
      return withSources(answerBidanHelp(ctx), ctx.intent);

    case "skdn":
      return withSources(answerSkdn(ctx), ctx.intent);

    case "visit-list":
      return withSources(answerBidanVisitList(ctx), ctx.intent);

    case "immunization":
      return withSources(answerBidanImmunization(ctx), ctx.intent);

    case "kader-workload":
      return withSources(answerBidanKaderWorkload(ctx), ctx.intent);

    case "coverage":
      return withSources(answerCoverage(ctx), ctx.intent);

    case "child":
      return withSources(answerBidanChild(ctx), ctx.intent);

    default:
      return withSources(answerBidanFallback(ctx), ctx.intent);
  }
}

/**
 * Cabang kader: intent yang sama, tetapi jawaban dibatasi wilayah
 * tugas kader ini sendiri (balita wilayahnya + tugas yang ditugaskan
 * kepadanya). Angka posyandu (SKDN/beban/cakupan) diarahkan ke bidan.
 */
function askMelatiKader(user: UserRow, question: string): AskAnswer {
  const ctx = buildKaderAskContext(user, question);

  switch (ctx.intent) {
    case "help":
      return answerKaderHelp(ctx);

    case "visit-list":
      return withSources(answerKaderVisitList(ctx), ctx.intent);

    case "immunization":
      return withSources(answerKaderImmunization(ctx), ctx.intent);

    case "child":
      return withSources(answerKaderChild(ctx), ctx.intent);

    case "skdn":
    case "kader-workload":
    case "coverage":
      return answerKaderBidanOnly(ctx);

    default:
      return answerKaderFallback(ctx);
  }
}
