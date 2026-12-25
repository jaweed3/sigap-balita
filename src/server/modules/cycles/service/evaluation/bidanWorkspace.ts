/**
 * Pandangan bidan lintas siklus untuk antrean kunjungan & evaluasi.
 *
 * Pindai ulang membuat siklus baru tanpa menduplikasi tugas yang sudah
 * berjalan di kader (carry-over di scanRun). Konsekuensinya tugas aktif dan
 * outcome-nya tetap menempel di siklus lama. Halaman yang hanya membaca
 * siklus terakhir kehilangan monitoring-nya; modul ini memperluas cakupan
 * baca TANPA memindahkan tugas antar siklus:
 *
 * - Antrean: tugas aktif (ASSIGNED/IN_PROGRESS/ESCALATED/RESCHEDULED) dari
 *   siklus lama ikut ditampilkan, persis seperti scope "latest" kader.
 * - Evaluasi: outcome tugas siklus lama ikut dihitung sampai siklusnya
 *   ditutup (CLOSED = arsip). Tugas yang sudah digantikan carry-over tidak
 *   dihitung dua kali.
 *
 * Trade-off: menutup siklus mengarsipkan hasil evaluasinya, tetapi tugas
 * aktif yang belum selesai tetap terlihat di antrean (closeCompletedTasks
 * memang tidak menutup tugas aktif) sampai tugas itu sendiri selesai.
 */
import { taskContextLine } from "@shared/agentContext";
import {
  evaluationCountsAcrossLiveTasks,
  latestCycle,
  listActiveTasksFromOlderCycles,
  listTaskOutcomesAcrossLiveTasks,
} from "@server/modules/cycles/repository/cycles";

function parseFlags(raw: unknown): any[] {
  if (Array.isArray(raw)) return raw;
  if (typeof raw !== "string") return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * Tambahkan tugas aktif siklus lama ke daftar tugas /summary. Tugas terbaru
 * tetap di depan; baris lama ditandai from_previous_cycle + label periode
 * agar UI bisa menjelaskan asalnya. Tidak ada baris yang muncul dua kali.
 */
export function withLiveTasks(summary: any, posyanduId: string): any {
  const latest = latestCycle(posyanduId);
  if (!latest) return summary;
  const base: any[] = Array.isArray(summary.tasks) ? summary.tasks : [];
  const seen = new Set(base.map((t) => t.id));
  const live = listActiveTasksFromOlderCycles(posyanduId, latest.id)
    .filter((t) => !seen.has(t.id))
    .map((t) => {
      const flags = parseFlags(t.reason_flags);
      return {
        ...t,
        reason_flags: flags,
        context_line: taskContextLine(flags, t.priority_score ?? 0),
        from_previous_cycle: true,
      };
    });
  if (live.length === 0) return summary;
  return { ...summary, tasks: [...base, ...live] };
}

/**
 * Ganti field evaluasi (counts/outcomes/absence/aged/task_outcomes) dengan
 * cakupan siklus terakhir + tugas hidup siklus lama. `realization` tetap
 * dari perhitungan siklus (tidak terkait tugas aktif lama).
 */
export function withLiveEvaluation(evaluation: any, posyanduId: string): any {
  const latest = latestCycle(posyanduId);
  if (!latest) return evaluation;
  return {
    ...evaluation,
    ...evaluationCountsAcrossLiveTasks(posyanduId, latest.id),
    task_outcomes: listTaskOutcomesAcrossLiveTasks(posyanduId, latest.id),
  };
}
