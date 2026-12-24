import type { Component } from "solid-js";
import {
  IconAgent,
  IconCheckCircle,
  IconEval,
  IconHelp,
  IconImport,
  IconMothers,
  IconReferral,
  IconSettings,
  IconVaccine,
  IconVisits,
} from "@client/components/icons/navIcons";
import { normalizeForSearch } from "@client/components/agentMode/helpers";

export interface AgentActionDef {
  id: string;
  title: string;
  subtitle: string;
  keywords: string;
  hash: string;
  icon: Component;
}

/** Katalog aksi dashboard bidan yang bisa ditemukan dari pencarian. */
export const ACTION_CATALOG: AgentActionDef[] = [
  {
    id: "approve-visit",
    title: "Setujui Kunjungan",
    subtitle: "Periksa antrean & setujui kunjungan anak",
    keywords:
      "setujui kunjungan antrian antrean approve persetujuan kunjungan rumah kunjungan berikutnya",
    hash: "#/visits",
    icon: () => <IconVisits />,
  },
  {
    id: "send-tasks",
    title: "Kirim Tugas ke Kader",
    subtitle: "Bagikan tugas yang sudah disetujui ke kader",
    keywords: "kirim tugas kader dispatch bagikan tugas",
    hash: "#/visits",
    icon: () => <IconCheckCircle />,
  },
  {
    id: "child-data",
    title: "Data Ibu & Balita",
    subtitle: "Profil, biodata & riwayat timbang balita",
    keywords: "data ibu balita profil biodata anak ibu riwayat",
    hash: "#/ibu",
    icon: () => <IconMothers />,
  },
  {
    id: "vaccines",
    title: "Vaksinasi",
    subtitle: "Status & catatan imunisasi balita",
    keywords: "vaksin vaksinasi imunisasi suntik",
    hash: "#/vaksin",
    icon: () => <IconVaccine />,
  },
  {
    id: "referrals",
    title: "Rujukan",
    subtitle: "Kandidat & pengiriman ke puskesmas",
    keywords: "rujukan referral puskesmas kirim",
    hash: "#/referrals",
    icon: () => <IconReferral />,
  },
  {
    id: "eval-wa",
    title: "Evaluasi & WA",
    subtitle: "Hasil kunjungan, log & balasan WhatsApp ibu",
    keywords:
      "evaluasi whatsapp wa pesan balasan ibu log hasil kunjungan komunikasi",
    hash: "#/eval",
    icon: () => <IconEval />,
  },
  {
    id: "import-data",
    title: "Impor Data",
    subtitle: "Unggah register & validasi data baru",
    keywords: "impor import csv register eppgbm asik unggah data",
    hash: "#/import",
    icon: () => <IconImport />,
  },
  {
    id: "agent-scan",
    title: "Pindaian Agen",
    subtitle: "Jalankan pindaian layanan terlewat",
    keywords: "pindaian pindai agen scan skdn jalankan ulang",
    hash: "#/agent",
    icon: () => <IconAgent />,
  },
  {
    id: "guide",
    title: "Panduan",
    subtitle: "Cara memakai SigapBalita",
    keywords: "panduan bantuan cara pakai help mulai",
    hash: "#/panduan",
    icon: () => <IconHelp />,
  },
  {
    id: "settings",
    title: "Pengaturan",
    subtitle: "Aturan pindaian, template & penugasan kader",
    keywords: "pengaturan setting aturan template jadwal penugasan",
    hash: "#/settings",
    icon: () => <IconSettings />,
  },
];

export function actionScore(a: AgentActionDef, rawQuery: string): number {
  const q = normalizeForSearch(rawQuery);
  if (!q) return 0;
  const title = normalizeForSearch(a.title);
  if (title.startsWith(q)) return 3;
  if (title.includes(q)) return 2;
  const haystack = `${title} ${normalizeForSearch(a.keywords)}`;
  return q.split(" ").every((t) => haystack.includes(t)) ? 1 : 0;
}

export type SearchItem =
  { kind: "child"; child: any } | { kind: "action"; action: AgentActionDef };
