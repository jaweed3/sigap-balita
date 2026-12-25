import type { Component } from "solid-js";
import {
  IconEval,
  IconMothers,
  IconReferral,
  IconVaccine,
  IconVisits,
} from "@client/components/icons/navIcons";
import { ageLabel, fmtDateOnly, taskStatusLabel } from "@client/lib/format";

function sexLabel(sex: unknown): string {
  const s = String(sex ?? "")
    .trim()
    .toUpperCase();
  if (s === "L" || s.startsWith("LAKI")) return "Laki-laki";
  if (s === "P" || s.startsWith("PEREMPUAN")) return "Perempuan";
  return "Belum tercatat";
}

function maskedPhone(phone: unknown): string | null {
  const p = String(phone ?? "").trim();
  if (!p) return null;
  return p.length > 6 ? `${p.slice(0, 2)}•••${p.slice(-4)}` : "tersimpan";
}

export function childActions(
  c: any,
): { label: string; hash: string; icon: Component }[] {
  const list: { label: string; hash: string; icon: Component }[] = [];
  if (c?.active_task?.status === "PENDING_MIDWIFE_APPROVAL") {
    list.push({
      label: "Setujui Kunjungan",
      hash: "#/visits",
      icon: () => <IconVisits />,
    });
  }
  list.push(
    { label: "Lihat Profil", hash: "#/ibu", icon: () => <IconMothers /> },
    { label: "Vaksinasi", hash: "#/vaksin", icon: () => <IconVaccine /> },
  );
  if (c?.mother_phone) {
    list.push({
      label: "Evaluasi & WA Ibu",
      hash: "#/eval",
      icon: () => <IconEval />,
    });
  }
  list.push({
    label: "Rujukan",
    hash: "#/referrals",
    icon: () => <IconReferral />,
  });
  return list;
}

export function biodataRows(c: any): { label: string; value: string }[] {
  const latest = c?.latest_measurement;
  const counts = c?.immunization_counts;
  const phone = maskedPhone(c?.mother_phone);
  const rows: { label: string; value: string }[] = [
    {
      label: "Tanggal lahir",
      value: c?.date_of_birth
        ? `${fmtDateOnly(c.date_of_birth)} (${ageLabel(c.date_of_birth)})`
        : "Belum tercatat",
    },
    { label: "Jenis kelamin", value: sexLabel(c?.sex) },
    {
      label: "Wilayah",
      value:
        [c?.rt_rw, c?.dasawisma ? `Dasawisma ${c.dasawisma}` : null]
          .filter(Boolean)
          .join(" · ") || "Belum tercatat",
    },
    {
      label: "Timbangan terakhir",
      value: latest
        ? `${latest.weight_kg} kg · ${fmtDateOnly(latest.measured_date ?? latest.period_label)}${
            latest.assessment?.label ? ` — ${latest.assessment.label}` : ""
          }`
        : "Belum ada timbangan",
    },
    {
      label: "Imunisasi",
      value: counts
        ? `${counts.given} sudah diberikan${counts.missed ? ` · ${counts.missed} terlewat` : ""}`
        : "Belum ada catatan",
    },
    {
      label: "WA ibu",
      value: phone ?? "Belum tercatat",
    },
  ];
  const reasons: string[] = Array.isArray(c?.attention_reasons)
    ? c.attention_reasons
    : [];
  if (reasons.length > 0) {
    rows.push({ label: "Perlu perhatian", value: reasons.join("; ") });
  } else if (c?.active_task?.status) {
    rows.push({
      label: "Status kunjungan",
      value: taskStatusLabel(c.active_task.status),
    });
  }
  if (c?.active_referral) {
    rows.push({
      label: "Rujukan",
      value: `Ada rujukan berjalan (${taskStatusLabel(c.active_referral.status) ?? c.active_referral.status})`,
    });
  }
  return rows;
}
