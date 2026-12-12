import type { UserRow } from "../repositories/users";
import { DomainError } from "./workflowService";
import type { AskAnswer } from "./agentAsk/types";
import { buildBidanAskContext, buildKaderAskContext } from "./agentAsk/context";
import {
  answerBidanFallback,
  answerBidanHelp,
  answerKaderBidanOnly,
  answerKaderFallback,
  answerKaderHelp,
  answerSkdn,
} from "./agentAsk/overview";
import {
  answerKaderVisitList,
  answerBidanVisitList,
} from "./agentAsk/visitList";
import {
  answerBidanImmunization,
  answerKaderImmunization,
} from "./agentAsk/immunization";
import { answerBidanChild, answerKaderChild } from "./agentAsk/childLookup";
import { answerCoverage } from "./agentAsk/coverage";
import { answerBidanKaderWorkload } from "./agentAsk/kaderWorkload";

export type { AskAnswer } from "./agentAsk/types";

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
      return answerBidanHelp(ctx);

    case "skdn":
      return answerSkdn(ctx);

    case "visit-list":
      return answerBidanVisitList(ctx);

    case "immunization":
      return answerBidanImmunization(ctx);

    case "kader-workload":
      return answerBidanKaderWorkload(ctx);

    case "coverage":
      return answerCoverage(ctx);

    case "child":
      return answerBidanChild(ctx);

    default:
      return answerBidanFallback(ctx);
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
      return answerKaderVisitList(ctx);

    case "immunization":
      return answerKaderImmunization(ctx);

    case "child":
      return answerKaderChild(ctx);

    case "skdn":
    case "kader-workload":
    case "coverage":
      return answerKaderBidanOnly(ctx);

    default:
      return answerKaderFallback(ctx);
  }
}
