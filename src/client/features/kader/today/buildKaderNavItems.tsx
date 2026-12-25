import type { NavItem } from "@client/components/Sidebar";
import {
  IconCheckCircle,
  IconHelp,
  IconMothers,
  IconSettings,
  IconVisits,
} from "@client/components/Icons";

/** Item navigasi sidebar kader dari hitungan ringkasan berjalan. */
export function buildKaderNavItems(args: {
  counts: any;
  wilayahAttention: number;
  historyBadge: number | undefined;
}): NavItem[] {
  const { counts, wilayahAttention, historyBadge } = args;
  return [
    {
      id: "hari",
      label: "Hari Ini",
      icon: <IconVisits />,
      badge:
        counts.counts.todo +
        counts.counts.in_progress +
        counts.counts.rescheduled,
      warn: counts.counts.rescheduled > 0,
    },
    {
      id: "wilayah",
      label: "Wilayah Saya",
      icon: <IconMothers />,
      badge: wilayahAttention,
    },
    {
      id: "riwayat",
      label: "Riwayat",
      icon: <IconCheckCircle />,
      badge: historyBadge,
    },
    { id: "pengaturan", label: "Pengaturan", icon: <IconSettings /> },
    {
      id: "panduan",
      label: "Buka panduan",
      icon: <IconHelp />,
      section: "Panduan",
    },
  ];
}
