import type { NavItem } from "@client/components/Sidebar";
import {
  IconAgent,
  IconEval,
  IconHelp,
  IconImport,
  IconMothers,
  IconReferral,
  IconSettings,
  IconVaccine,
  IconVisits,
} from "@client/components/Icons";
import type { TaskCounts } from "@client/features/bidan/shared/types";

export interface BidanNavSources {
  counts: TaskCounts;
  summaryS?: number;
  missedVaccines?: number;
  referralsLength: number;
  referralPending: number;
  waAttentionCount: number;
}

export function buildBidanNavItems(s: BidanNavSources): NavItem[] {
  return [
    {
      id: "visits",
      label: "Data Anak Perlu Kunjungan",
      icon: <IconVisits />,
      badge: s.counts.total,
    },
    {
      id: "ibu",
      label: "Data Ibu & Balita",
      icon: <IconMothers />,
      badge: s.summaryS,
    },
    {
      id: "vaksin",
      label: "Vaksinasi",
      icon: <IconVaccine />,
      badge: s.missedVaccines,
      warn: (s.missedVaccines ?? 0) > 0,
    },
    {
      id: "referrals",
      label: "Rujukan",
      icon: <IconReferral />,
      badge: s.referralsLength,
      warn: s.referralPending > 0,
    },
    {
      id: "eval",
      label: "Evaluasi & WA",
      icon: <IconEval />,
      // Badge = yang perlu perhatian (tanda bahaya / belum terkirim),
      // bukan total pesan — angka yang bisa ditindaklanjuti.
      badge: s.waAttentionCount || undefined,
      warn: s.waAttentionCount > 0,
    },
    { id: "import", label: "Impor Data", icon: <IconImport /> },
    {
      id: "agent",
      label: "Pindaian Agen",
      icon: <IconAgent />,
      badge: s.counts.pending,
      warn: s.counts.pending > 0,
    },
    { id: "settings", label: "Pengaturan", icon: <IconSettings /> },
    {
      id: "panduan",
      label: "Buka panduan",
      icon: <IconHelp />,
      section: "Panduan",
    },
  ];
}
