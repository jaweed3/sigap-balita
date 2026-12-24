import {
  TASK_HUMAN,
  displayName,
  normalize,
} from "@server/modules/agent/service/agentAsk/context";
import type {
  BidanAskContext,
  KaderAskContext,
} from "@server/modules/agent/service/agentAsk/context";
import type { AskAnswer } from "@server/modules/agent/service/agentAsk/types";

export function answerBidanChild({
  intent,
  children,
  childName,
  dtoFor,
}: BidanAskContext): AskAnswer {
  const target =
    children.find(
      (c) => normalize(c.child_name ?? "") === normalize(childName ?? ""),
    ) ??
    children.find((c) =>
      normalize(c.child_name ?? "").includes(normalize(childName ?? "")),
    );
  if (!target) {
    return {
      intent: "fallback",
      title: "Anaknya tidak ketemu",
      lines: [
        `Saya tidak menemukan balita bernama “${childName}” di data. Periksa ejaannya, atau cari lewat kotak pencarian di atas.`,
      ],
      children: [],
    };
  }
  const dto = dtoFor(target.id);
  const latest = dto?.latest_measurement;
  const counts = dto?.immunization_counts;
  const missedAntigens = (dto?.immunizations ?? [])
    .filter((i: any) => i.dose_status === "MISSED")
    .map((i: any) => i.antigen);
  const lines: string[] = [];
  lines.push(
    latest
      ? `Timbangan terakhir ${latest.weight_kg} kg pada ${latest.measured_date}${latest.assessment?.label ? ` — ${latest.assessment.label}` : ""}.`
      : "Belum ada timbangan tercatat.",
  );
  lines.push(
    counts
      ? `Imunisasi: ${counts.given} sudah diberikan${counts.missed ? `, ${counts.missed} tertinggal (${missedAntigens.join(", ")})` : ""}.`
      : "Imunisasi belum ada catatan.",
  );
  lines.push(
    dto?.attention_reasons?.length > 0
      ? `Perlu perhatian: ${dto.attention_reasons.join("; ")}.`
      : "Tidak ada perhatian khusus pada data terakhir.",
  );
  if (dto?.active_task?.status) {
    lines.push(
      `Kunjungan bulan ini: ${TASK_HUMAN[dto.active_task.status] ?? dto.active_task.status}.`,
    );
  }
  return {
    intent,
    title: displayName(target),
    lines,
    children: dto ? [dto] : [],
  };
}

export function answerKaderChild({
  intent,
  kaderChildren,
  childName,
}: KaderAskContext): AskAnswer {
  const target =
    kaderChildren.find(
      (c) => normalize(c.child_name ?? "") === normalize(childName ?? ""),
    ) ??
    kaderChildren.find((c) =>
      normalize(c.child_name ?? "").includes(normalize(childName ?? "")),
    );
  if (!target) {
    return {
      intent: "fallback",
      title: "Anaknya tidak ketemu di wilayahmu",
      lines: [
        `Saya tidak menemukan balita bernama “${childName}” di wilayah tugasmu. Mungkin anak itu di wilayah kader lain — tanyakan Bu Bidan bila perlu.`,
      ],
      children: [],
    };
  }
  const latest = target.latest_measurement;
  const counts = target.immunization_counts;
  const lines: string[] = [];
  lines.push(
    latest
      ? `Timbangan terakhir ${latest.weight_kg} kg pada ${latest.measured_date}${latest.assessment?.label ? ` — ${latest.assessment.label}` : ""}.`
      : "Belum ada timbangan tercatat.",
  );
  lines.push(
    counts
      ? `Imunisasi: ${counts.given} sudah diberikan${counts.missed ? `, ${counts.missed} terlewat` : ""}.`
      : "Imunisasi belum ada catatan.",
  );
  lines.push(
    target.attention_reasons?.length > 0
      ? `Perlu perhatian: ${target.attention_reasons.join("; ")}.`
      : "Tidak ada perhatian khusus pada data terakhir.",
  );
  if (target.active_task?.status) {
    lines.push(
      `Status tugasmu: ${TASK_HUMAN[target.active_task.status] ?? target.active_task.status}.`,
    );
  }
  return { intent, title: displayName(target), lines, children: [target] };
}
