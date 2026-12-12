import { TASK_HUMAN, humanPeriod } from "./context";
import type { BidanAskContext, KaderAskContext } from "./context";
import { parse } from "../summary/shared";
import { listKaderTasks } from "../../repositories/cycles";
import type { AskAnswer } from "./types";

export function answerBidanVisitList({
  intent,
  period,
  visitFlags,
  dtoFor,
}: BidanAskContext): AskAnswer {
  const flags = visitFlags();
  if (flags.length === 0) {
    return {
      intent,
      title: "Perlu kunjungan",
      lines: [
        `Tidak ada anak yang perlu kunjungan pada ${humanPeriod(period)}.`,
      ],
      children: [],
    };
  }
  return {
    intent,
    title: `${flags.length} anak perlu kunjungan — ${humanPeriod(period)}`,
    // Baris per anak tampil sebagai kartu hasil di UI — jangan
    // diulang sebagai teks (dulu tampil dua kali).
    lines: [
      ...(flags.length > 5
        ? [
            `Menampilkan 5 teratas. …dan ${flags.length - 5} anak lain — daftar lengkapnya ada di Data Anak Perlu Kunjungan.`,
          ]
        : []),
    ],
    // DTO sampai 12 untuk paging Next Page di UI (baris teks tetap 5).
    // ask_hint = alasan pindaian anak ini, untuk sub-baris kartu hasil.
    children: flags
      .slice(0, 12)
      .map((f) => {
        const d = dtoFor(f.child_id);
        return d ? { ...d, ask_hint: f.reasons.join(", ") } : null;
      })
      .filter(Boolean),
  };
}

export function answerKaderVisitList({
  intent,
  user,
  byId,
}: KaderAskContext): AskAnswer {
  const tasks = listKaderTasks(user.id, user.posyandu_id, {
    scope: "latest",
  })
    .filter((t) =>
      ["ASSIGNED", "IN_PROGRESS", "ESCALATED", "RESCHEDULED"].includes(
        t.status,
      ),
    )
    .sort((a, b) => (b.priority_score ?? 0) - (a.priority_score ?? 0));
  if (tasks.length === 0) {
    return {
      intent,
      title: "Tugasku hari ini",
      lines: [
        "Tidak ada tugas yang menunggu kunjunganmu saat ini. Semua sudah tercatat, atau Bu Bidan belum mengirim tugas baru.",
      ],
      children: [],
    };
  }
  const whyOf = (t: any) => {
    const flags = parse(t.reason_flags);
    return Array.isArray(flags?.reasons) && flags.reasons.length
      ? flags.reasons.join(", ")
      : (TASK_HUMAN[t.status] ?? t.status);
  };
  return {
    intent,
    title: `${tasks.length} tugas menunggumu`,
    // Per-tugas tampil sebagai kartu hasil di UI — jangan diulang teks.
    lines: [
      ...(tasks.length > 5
        ? [
            `Menampilkan 5 teratas. …dan ${tasks.length - 5} tugas lain — lihat semuanya di Hari Ini.`,
          ]
        : []),
    ],
    children: tasks
      .slice(0, 12)
      .map((t) => {
        const d = byId.get(t.child_id);
        return d ? { ...d, ask_hint: whyOf(t) } : null;
      })
      .filter(Boolean),
  };
}
