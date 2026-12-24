import {
  listChildren,
  listImmunizations,
  listMeasurements,
} from "@server/modules/children/repository/children";
import { latestConfirmedImportRun } from "@server/modules/imports/repository/imports";
import { latestCycle } from "@server/modules/cycles/repository/cycles";
import { findPosyandu } from "@server/modules/shared/repository/posyandus";
import type { UserRow } from "@server/modules/users/repository/users";
import { parseScanConfig } from "@server/modules/settings/domain/bidanSettings";
import {
  ASK_EXAMPLES,
  detectAskIntent,
} from "@server/modules/agent/domain/agentAsk";
import { scanMissingServices } from "@server/modules/agent/domain/scan";
import { getChildDetail } from "@server/modules/summary/service/summary/childDetail";
import { getKaderChildren } from "@server/modules/summary/service/summary/kaderSummary";

export function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .replace(/\s+/g, " ");
}

export function humanPeriod(period: string): string {
  const d = new Date(`${period}-01T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return period;
  return new Intl.DateTimeFormat("id-ID", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(d);
}

export function displayName(c: { child_name?: string | null }): string {
  return c?.child_name?.trim() || "Balita";
}

export const TASK_HUMAN: Record<string, string> = {
  PENDING_MIDWIFE_APPROVAL: "menunggu persetujuan bidan",
  APPROVED: "sudah disetujui, siap dikirim ke kader",
  DRAFT: "ditunda bidan",
  ASSIGNED: "sudah dikirim ke kader, belum dikunjungi",
  IN_PROGRESS: "sedang dikunjungi kader",
  COMPLETED: "kunjungan sudah selesai",
  ESCALATED: "dieskalasikan ke bidan",
  RESCHEDULED: "dijadwalkan ulang",
  CLOSED: "ditutup",
};

export function buildBidanAskContext(user: UserRow, question: string) {
  const posyanduId = user.posyandu_id;
  const children = listChildren(posyanduId);
  const measurements = listMeasurements(posyanduId);
  const immunizations = listImmunizations(posyanduId);
  const cycle = latestCycle(posyanduId);
  const posyandu = findPosyandu(posyanduId);
  const scanCfg = parseScanConfig(posyandu?.scan_config);

  const period =
    latestConfirmedImportRun(posyanduId)?.period_label ??
    [...new Set(measurements.map((m) => m.period_label))].sort().at(-1) ??
    "";

  const immByChild = new Map<string, typeof immunizations>();
  for (const im of immunizations) {
    const arr = immByChild.get(im.child_id) ?? [];
    arr.push(im);
    immByChild.set(im.child_id, arr);
  }

  function dtoFor(id: string): any | null {
    try {
      return getChildDetail(user, id);
    } catch {
      return null;
    }
  }

  function visitFlags() {
    return scanMissingServices({
      children,
      measurements,
      immunizations,
      period,
      weights: scanCfg.weights,
      absentMonthsTrigger: scanCfg.absentMonthsTrigger,
    }).filter((f) => f.codes.some((c) => c !== "SOURCE_MARKER_BGM"));
  }

  const { intent, childName } = detectAskIntent(
    question,
    children.map((c) => c.child_name ?? ""),
  );

  const examples = () => ASK_EXAMPLES.map((e) => `• ${e}`);
  return {
    user,
    children,
    measurements,
    immunizations,
    cycle,
    posyandu,
    scanCfg,
    period,
    immByChild,
    dtoFor,
    visitFlags,
    intent,
    childName,
    examples,
  };
}

export type BidanAskContext = ReturnType<typeof buildBidanAskContext>;

export function buildKaderAskContext(user: UserRow, question: string) {
  // Konteks ask kader = SELURUH wilayah, bukan 50 anak pertama
  // (UNIDA-521): halaman diambil sampai habis agar anak ke-51+ tetap
  // ketemu saat ditanya namanya.
  const kaderChildren: any[] = [];
  for (let page = 1; ; page++) {
    const result = getKaderChildren(user, { perPage: 50, page });
    kaderChildren.push(...result.children);
    if (page >= result.pagination.totalPages) break;
  }
  const byId = new Map(kaderChildren.map((c) => [c.id, c]));
  const { intent, childName } = detectAskIntent(
    question,
    kaderChildren.map((c) => c.child_name ?? ""),
  );

  const kaderExamples = () => [
    "• Tugas saya hari ini apa saja?",
    "• Siapa yang perlu saya kunjungi?",
    "• Imunisasi apa yang tertinggal di wilayah saya?",
    "• Berat Citra berapa?",
  ];
  return { user, kaderChildren, byId, intent, childName, kaderExamples };
}

export type KaderAskContext = ReturnType<typeof buildKaderAskContext>;
