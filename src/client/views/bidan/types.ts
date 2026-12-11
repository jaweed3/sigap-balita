import type { RtCoverageDrop, RtLoadRow } from "../../../shared/agentContext";

/** Tab halaman dashboard bidan (disimpan di URL hash, lihat useHashPageTab). */
export type PageTab =
  | "visits"
  | "ibu"
  | "vaksin"
  | "referrals"
  | "eval"
  | "import"
  | "import-validation"
  | "agent"
  | "settings"
  | "panduan";

/** Saringan antrean kunjungan di halaman Perlu Kunjungan. */
export type QueueFilter = "all" | "pending" | "approved" | "postponed" | "sent";

/** Ringkasan jumlah tugas per status untuk KPI & badge navigasi. */
export interface TaskCounts {
  total: number;
  pending: number;
  approved: number;
  postponed: number;
  sent: number;
  done: number;
}

/** SKDN satu siklus (bentuk keluaran computeSKDN di server). */
export interface SkdnSummary {
  S: number;
  K: number;
  D: number;
  N: number;
  dPerS: number | null;
  dPerK: number | null;
  nPerD: number | null;
}

/**
 * Ringkasan eksekutif agen untuk panel di halaman Pindaian Agen — before–after
 * siklus, penurunan cakupan per RT, dan beban kader per RT. Antrean
 * Perlu Kunjungan TIDAK memakai ini: prioritasnya tercermin langsung dari
 * urutan daftar tugas (server mengurutkan priority_score DESC).
 */
export interface AgentBrief {
  period: string;
  tasks_total: number;
  pending: number;
  previous: {
    period: string;
    tasks_total: number;
    pending: number;
    summary: SkdnSummary | null;
  } | null;
  rt_drop: RtCoverageDrop | null;
  rt_load: RtLoadRow[];
  summary: SkdnSummary | null;
}

/**
 * Pembungkus aksi bersama milik container BidanView: menjalankan mutasi,
 * me-reset state popup/konfirmasi, lalu menampilkan hasil sebagai popup
 * (`popup=true`) atau alert inline.
 */
export type ActFn = (fn: () => Promise<unknown>, ok: string) => Promise<void>;
