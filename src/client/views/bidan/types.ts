/** Tab halaman dashboard bidan (disimpan di URL hash, lihat useHashPageTab). */
export type PageTab = "visits" | "ibu" | "vaksin" | "referrals" | "eval" | "agent" | "settings";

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

/**
 * Pembungkus aksi bersama milik container BidanView: menjalankan mutasi,
 * me-reset state popup/konfirmasi, lalu menampilkan hasil sebagai popup
 * (`popup=true`) atau alert inline.
 */
export type ActFn = (fn: () => Promise<unknown>, ok: string) => Promise<void>;
