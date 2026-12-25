import { childDisplayName } from "@client/lib/format";
import type {
  PageTab,
  QueueFilter,
  TaskCounts,
} from "@client/features/bidan/shared/types";

/** Hitung tugas per status untuk KPI dashboard dan badge navigasi. */
export function countTasks(list: any[]): TaskCounts {
  const pending = list.filter(
    (t) => t.status === "PENDING_MIDWIFE_APPROVAL",
  ).length;
  const approved = list.filter((t) => t.status === "APPROVED").length;
  const postponed = list.filter((t) => t.status === "DRAFT").length;
  const sent = list.filter(
    (t) =>
      !["PENDING_MIDWIFE_APPROVAL", "APPROVED", "DRAFT"].includes(t.status),
  ).length;
  const done = list.filter((t) =>
    ["COMPLETED", "CLOSED"].includes(t.status),
  ).length;
  return { total: list.length, pending, approved, postponed, sent, done };
}

/** Saring & cari antrean kunjungan berdasarkan filter status dan kata kunci. */
export function filterTasks(
  list: any[],
  filter: QueueFilter,
  query: string,
): any[] {
  const q = query.trim().toLowerCase();
  let result = list;
  if (filter === "pending")
    result = result.filter((t) => t.status === "PENDING_MIDWIFE_APPROVAL");
  else if (filter === "approved")
    result = result.filter((t) => t.status === "APPROVED");
  else if (filter === "postponed")
    result = result.filter((t) => t.status === "DRAFT");
  else if (filter === "sent")
    result = result.filter(
      (t) =>
        !["PENDING_MIDWIFE_APPROVAL", "APPROVED", "DRAFT"].includes(t.status),
    );

  if (!q) return result;
  return result.filter((t) =>
    `${childDisplayName(t)} ${t.mother_name ?? ""} ${t.child_alias ?? ""} ${t.rt_rw ?? ""}`
      .toLowerCase()
      .includes(q),
  );
}

/**
 * ID tugas "prioritas tertinggi" untuk aksen di antrean: yang berstatus
 * Menunggu, diambil `count` teratas dari skor prioritas. Ini satu-satunya
 * sumber penanda urgensi di Perlu Kunjungan — daftarnya sendiri sudah
 * terurut priority_score DESC dari server, jadi tidak perlu section
 * "prioritas mendesak" terpisah yang menduplikasi baris yang sama.
 */
export function topPriorityIds(list: any[], count = 3): Set<string> {
  return new Set(
    list
      .filter((t) => t.status === "PENDING_MIDWIFE_APPROVAL")
      .sort((a, b) => (b.priority_score ?? 0) - (a.priority_score ?? 0))
      .slice(0, count)
      .map((t) => t.id),
  );
}

/** Judul header per tab dashboard. Tab kunjungan: label tetap + periode siklus aktif sebagai konteks bulan. */
export function pageTitleFor(page: PageTab, _cyclePeriod?: string): string {
  if (page === "ibu") return "Data Ibu & Balita";
  if (page === "vaksin") return "Vaksinasi";
  if (page === "referrals") return "Rujukan";
  if (page === "eval") return "Evaluasi & WA";
  if (page === "import") return "Impor Data";
  if (page === "import-validation") return "Validasi Impor";
  if (page === "agent") return "Pindaian Agen";
  if (page === "settings") return "Pengaturan";
  if (page === "panduan") return "Panduan";
  return "Data Anak Perlu Kunjungan";
}
