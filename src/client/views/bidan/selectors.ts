import { childDisplayName } from "../../lib/format";
import type { PageTab, QueueFilter, TaskCounts } from "./types";

/** Hitung tugas per status untuk KPI dashboard dan badge navigasi. */
export function countTasks(list: any[]): TaskCounts {
  const pending = list.filter((t) => t.status === "PENDING_MIDWIFE_APPROVAL").length;
  const approved = list.filter((t) => t.status === "APPROVED").length;
  const postponed = list.filter((t) => t.status === "DRAFT").length;
  const sent = list.filter((t) => !["PENDING_MIDWIFE_APPROVAL", "APPROVED", "DRAFT"].includes(t.status)).length;
  const done = list.filter((t) => ["COMPLETED", "CLOSED"].includes(t.status)).length;
  return { total: list.length, pending, approved, postponed, sent, done };
}

/** Saring & cari antrean kunjungan berdasarkan filter status dan kata kunci. */
export function filterTasks(list: any[], filter: QueueFilter, query: string): any[] {
  const q = query.trim().toLowerCase();
  let result = list;
  if (filter === "pending") result = result.filter((t) => t.status === "PENDING_MIDWIFE_APPROVAL");
  else if (filter === "approved") result = result.filter((t) => t.status === "APPROVED");
  else if (filter === "postponed") result = result.filter((t) => t.status === "DRAFT");
  else if (filter === "sent") result = result.filter((t) => !["PENDING_MIDWIFE_APPROVAL", "APPROVED", "DRAFT"].includes(t.status));

  if (!q) return result;
  return result.filter((t) =>
    `${childDisplayName(t)} ${t.mother_name ?? ""} ${t.child_alias ?? ""} ${t.rt_rw ?? ""}`.toLowerCase().includes(q)
  );
}

/** Judul header per tab dashboard. */
export function pageTitleFor(page: PageTab): string {
  if (page === "ibu") return "Data Ibu & Balita";
  if (page === "vaksin") return "Vaksinasi";
  if (page === "referrals") return "Rujukan";
  if (page === "eval") return "Evaluasi & WA";
  if (page === "agent") return "Jejak Agen";
  if (page === "settings") return "Pengaturan";
  return "November 2026";
}
