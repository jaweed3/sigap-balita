/**
 * Rencana agent yang jujur untuk tampilan bidan: dekomposisi alur sistem
 * yang memang dijalankan server, bukan reasoning model yang dikarang.
 * Tiap langkah terhubung ke nama tool kanonis pada jejak /api/agent-trace.
 */

export interface AgentPlanStep {
  id: string;
  label: string;
  detail: string;
  tools: readonly string[];
}

export const AGENT_PLAN_STEPS: readonly AgentPlanStep[] = [
  {
    id: "read-register",
    label: "Membaca register yang dikonfirmasi",
    detail:
      "Memeriksa balita, catatan timbang, dan imunisasi dari impor yang sudah dikonfirmasi bidan.",
    tools: [
      "import_source_exports",
      "get_register_overview",
      "compute_skdn",
      "compute_skn",
    ],
  },
  {
    id: "scan-missing",
    label: "Memindai layanan terlewat",
    detail:
      "Memisahkan anak yang perlu kunjungan dari anak yang perlu verifikasi data register.",
    tools: [
      "scan_missing_services",
      "get_coverage_by_rt",
      "get_kader_workload",
      "get_child_history",
      "draft_household_brief",
    ],
  },
  {
    id: "build-queue",
    label: "Menyusun antrean sesuai kapasitas",
    detail:
      "Mengurutkan risiko per RT, membatasi antrean aktif, dan memisahkan daftar tunggu tanpa tugas.",
    tools: ["propose_home_visit_queue", "build_home_visit_queue"],
  },
  {
    id: "draft-reminders",
    label: "Menyiapkan draf pengingat",
    detail:
      "Menulis draf pesan yang belum terkirim untuk diperiksa bidan sebelum masuk outbox.",
    tools: ["draft_reminder_message"],
  },
  {
    id: "await-approval",
    label: "Berhenti di persetujuan bidan",
    detail:
      "Tidak ada tugas aktif atau pesan keluar sebelum bidan menyetujui satu per satu.",
    tools: ["request_midwife_approval", "llm_orchestration"],
  },
];

export type PlanStepState = "done" | "active" | "todo";

/** Langkah yang sudah terhubung ke tool call ditandai selesai; selama
 *  pindaian berjalan, satu langkah berikutnya ditandai sedang berjalan. */
export function planStepStates(
  toolNames: readonly string[],
  running: boolean,
): PlanStepState[] {
  const done = AGENT_PLAN_STEPS.map((step) =>
    step.tools.some((tool) => toolNames.includes(tool)),
  );
  const firstUndone = done.indexOf(false);
  const activeIndex = firstUndone === -1 ? 0 : firstUndone;
  return AGENT_PLAN_STEPS.map((_, index) => {
    if (done[index]) return "done";
    if (running && index === activeIndex) return "active";
    return "todo";
  });
}

/** Hubungkan satu tool call ke langkah rencana yang sesuai. */
export function planStepForTool(toolName: string): string | null {
  return (
    AGENT_PLAN_STEPS.find((step) => step.tools.includes(toolName))?.id ?? null
  );
}

/** Entri jejak untuk satu langkah rencana. Dipakai bersama oleh label
 *  hitungan kartu rencana dan penyaringan panel jejak agar selalu cocok,
 *  termasuk tool yang dipanggil berulang. */
export function entriesForPlanStep<T extends { planStepId: string | null }>(
  entries: readonly T[],
  stepId: string,
): T[] {
  return entries.filter((entry) => entry.planStepId === stepId);
}
