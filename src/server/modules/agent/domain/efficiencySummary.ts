import type {
  CapacityQueue,
  ChildInput,
  EfficiencySummary,
} from "@shared/types";
import { EFFICIENCY_SIMULATION_LABEL } from "@shared/types";

/**
 * Ringkasan efisiensi transparan (UNIDA-534): domain murni yang membandingkan
 * kunjungan terarah dari antrean aktif capacity_queue (UNIDA-532) terhadap
 * skenario kunjungan menyeluruh ke semua balita terdaftar pada periode.
 *
 * Semua angka berasal dari capacity_queue dan baris register yang sudah ada,
 * dihitung server sehingga fallback deterministik dan LLM menghasilkan kontrak
 * yang identik. Tidak ada kolom dataset baru dan tidak ada klaim dampak
 * terukur di lapangan.
 */

/**
 * Asumsi eksplisit 30 menit per kunjungan rumah. Belum ada field menit di
 * scan_config bidan maupun dataset register, sehingga nilainya menjadi
 * parameter domain dengan bawaan ini dan selalu ikut terbit di kontrak data.
 */
export const DEFAULT_EFFICIENCY_MINUTES_PER_VISIT = 30;

export interface EfficiencySummaryInput {
  period: string;
  capacityQueue: CapacityQueue;
  /** Baris register yang sama dengan input pindai, tanpa menambah field dataset. */
  children: Pick<ChildInput, "date_of_birth" | "status">[];
  /** Menit per kunjungan; default 30, dapat diatur pemanggil domain. */
  minutesPerVisit?: number;
}

function resolveMinutesPerVisit(value: number | undefined): number {
  if (value === undefined) return DEFAULT_EFFICIENCY_MINUTES_PER_VISIT;
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error("Asumsi menit per kunjungan harus bilangan positif");
  }
  return value;
}

/**
 * Populasi menyeluruh: balita aktif pada register posyandu yang lahir pada
 * atau sebelum awal periode pindaian. Ini persis populasi yang dilalui
 * scanMissingServices untuk periode itu (status ACTIVE dan tanggal lahir
 * tidak melebihi tanggal 1 bulan periode), tanpa seleksi berdasarkan flag.
 */
export function registeredChildrenInPeriod(
  children: Pick<ChildInput, "date_of_birth" | "status">[],
  period: string,
): number {
  const periodStart = `${period}-01`;
  return children.filter(
    (c) => c.status === "ACTIVE" && c.date_of_birth <= periodStart,
  ).length;
}

function savingsPercent(saved: number, blanket: number): number {
  return blanket > 0 ? Math.round((saved / blanket) * 1000) / 10 : 0;
}

export function buildEfficiencySummary(
  input: EfficiencySummaryInput,
): EfficiencySummary {
  const minutesPerVisit = resolveMinutesPerVisit(input.minutesPerVisit);
  const targetedVisits = input.capacityQueue.active_queue.length;
  const blanketVisits = registeredChildrenInPeriod(
    input.children,
    input.period,
  );
  if (targetedVisits > blanketVisits) {
    throw new Error(
      "Jumlah antrean aktif melebihi balita terdaftar pada periode; capacity_queue tidak konsisten dengan register",
    );
  }

  const visitsSaved = blanketVisits - targetedVisits;
  const percent = savingsPercent(visitsSaved, blanketVisits);
  const targetedHours = (targetedVisits * minutesPerVisit) / 60;
  const blanketHours = (blanketVisits * minutesPerVisit) / 60;
  const hoursSaved = (visitsSaved * minutesPerVisit) / 60;
  const { capacity_per_kader, waitlist_count } = input.capacityQueue.summary;
  const blanketDefinition =
    "Kunjungan menyeluruh berarti mengunjungi semua balita aktif terdaftar pada register posyandu yang lahir pada atau sebelum awal periode pindaian (populasi yang sama dengan pindaian layanan terlewat), tanpa memilih berdasarkan flag.";

  return {
    period: input.period,
    simulation_label: EFFICIENCY_SIMULATION_LABEL,
    minutes_per_visit: minutesPerVisit,
    blanket_definition: blanketDefinition,
    targeted_visits: targetedVisits,
    blanket_visits: blanketVisits,
    visits_saved: visitsSaved,
    savings_percent: percent,
    targeted_hours: targetedHours,
    blanket_hours: blanketHours,
    hours_saved: hoursSaved,
    assumptions: [
      `${EFFICIENCY_SIMULATION_LABEL}. Angka ini perbandingan dua skenario dari data demo sintetis, bukan hasil validasi lapangan atau penghematan waktu terukur.`,
      `Kunjungan terarah adalah ${targetedVisits} anak pada antrean aktif sadar kapasitas yang menunggu persetujuan bidan, dengan kapasitas ${capacity_per_kader} kunjungan per kader; ${waitlist_count} anak lain masuk daftar tunggu tanpa tugas aktif.`,
      `${blanketDefinition} Jumlah pada periode ini: ${blanketVisits} anak.`,
      `Estimasi jam kader memakai asumsi ${minutesPerVisit} menit per kunjungan, yaitu jumlah kunjungan dikali ${minutesPerVisit} lalu dibagi 60. Parameter minutesPerVisit dapat diatur pada perhitungan domain; belum ada pengaturan menit per kunjungan di scan_config bidan.`,
      "Persentase penghematan adalah selisih kunjungan menyeluruh dikurangi kunjungan terarah, dibagi kunjungan menyeluruh lalu dikali 100. Bila kunjungan menyeluruh 0, persentase ditetapkan 0.",
    ],
  };
}
