import { db } from "@server/infrastructure/db";

export function evaluationCounts(cycleId: string): {
  counts: any[];
  outcomes: any[];
  absence_reasons: any[];
  aged_tasks: any[];
} {
  const counts = db
    .query(
      `SELECT status, COUNT(*) AS n FROM visit_tasks WHERE cycle_id = ? GROUP BY status`,
    )
    .all(cycleId);
  const outcomes = db
    .query(
      `
    SELECT o.outcome_code, COUNT(*) AS n FROM visit_outcomes o
    JOIN visit_tasks t ON t.id = o.task_id WHERE t.cycle_id = ? GROUP BY o.outcome_code`,
    )
    .all(cycleId);
  const absence_reasons = db
    .query(
      `
    SELECT o.absence_reason, COUNT(*) AS n FROM visit_outcomes o
    JOIN visit_tasks t ON t.id = o.task_id
    WHERE t.cycle_id = ? AND o.absence_reason IS NOT NULL
    GROUP BY o.absence_reason ORDER BY n DESC`,
    )
    .all(cycleId);
  // Tugas aktif yang lewat janji (outcome terakhir) atau terbuka >= 7 hari
  // sejak dikirim — daftar tindak lanjut bidan minggu ini.
  const aged_tasks = db
    .query(
      `
    SELECT t.id AS task_id, t.status, t.priority_score, t.assigned_at,
           c.child_name, c.child_alias, c.mother_name, c.rt_rw,
           u.display_name AS kader_label,
           o.promised_date, o.outcome_code AS last_outcome_code, o.reported_at AS last_outcome_at
    FROM visit_tasks t
    JOIN children c ON c.id = t.child_id
    JOIN users u ON u.id = t.assigned_kader_id
    LEFT JOIN visit_outcomes o ON o.id = (
      SELECT id FROM visit_outcomes WHERE task_id = t.id ORDER BY reported_at DESC, created_at DESC LIMIT 1)
    WHERE t.cycle_id = ?
      AND t.status IN ('ASSIGNED','IN_PROGRESS','RESCHEDULED')
      AND (
        (o.promised_date IS NOT NULL AND o.promised_date < date('now'))
        OR date(COALESCE(t.assigned_at, t.created_at)) <= date('now','-7 days')
      )
    ORDER BY COALESCE(o.promised_date, t.assigned_at, t.created_at) ASC
    LIMIT 20`,
    )
    .all(cycleId) as any[];
  return { counts, outcomes, absence_reasons, aged_tasks };
}

/**
 * Cakupan tugas untuk evaluasi bidan lintas siklus: seluruh tugas siklus
 * terakhir PLUS tugas yang masih hidup dari siklus sebelumnya. Pindai
 * ulang tidak menduplikasi tugas aktif (carry-over), jadi tanpa cakupan
 * ini outcome-nya menghilang dari halaman Evaluasi.
 *
 * Tugas siklus lama yang sudah CLOSED (arsip setelah siklus ditutup) atau
 * sudah digantikan carry-over (PENDING/APPROVED/DRAFT) sengaja tidak ikut
 * agar tidak dihitung dua kali.
 *
 * Placeholder: `latestCycleId` dua kali, setelah `posyanduId`.
 */
const LIVE_EVALUATION_SCOPE = `(
  t.cycle_id = ?
  OR (
    t.cycle_id <> ?
    AND sc.status <> 'CLOSED'
    AND t.status IN ('ASSIGNED','IN_PROGRESS','COMPLETED','ESCALATED','RESCHEDULED')
  )
)`;

/**
 * Ringkasan evaluasi untuk siklus terakhir + tugas hidup siklus lama.
 * Bentuk keluaran sama dengan evaluationCounts agar bisa langsung
 * menggantikan field-nya di halaman Evaluasi.
 */
export function evaluationCountsAcrossLiveTasks(
  posyanduId: string,
  latestCycleId: string,
): {
  counts: any[];
  outcomes: any[];
  absence_reasons: any[];
  aged_tasks: any[];
} {
  const scopeParams = [posyanduId, latestCycleId, latestCycleId];
  const counts = db
    .query(
      `SELECT t.status, COUNT(*) AS n
       FROM visit_tasks t
       JOIN scan_cycles sc ON sc.id = t.cycle_id
       WHERE t.posyandu_id = ? AND ${LIVE_EVALUATION_SCOPE}
       GROUP BY t.status`,
    )
    .all(...(scopeParams as any[]));
  const outcomes = db
    .query(
      `SELECT o.outcome_code, COUNT(*) AS n
       FROM visit_outcomes o
       JOIN visit_tasks t ON t.id = o.task_id
       JOIN scan_cycles sc ON sc.id = t.cycle_id
       WHERE t.posyandu_id = ? AND ${LIVE_EVALUATION_SCOPE}
       GROUP BY o.outcome_code`,
    )
    .all(...(scopeParams as any[]));
  const absence_reasons = db
    .query(
      `SELECT o.absence_reason, COUNT(*) AS n
       FROM visit_outcomes o
       JOIN visit_tasks t ON t.id = o.task_id
       JOIN scan_cycles sc ON sc.id = t.cycle_id
       WHERE t.posyandu_id = ? AND o.absence_reason IS NOT NULL
         AND ${LIVE_EVALUATION_SCOPE}
       GROUP BY o.absence_reason ORDER BY n DESC`,
    )
    .all(...(scopeParams as any[]));
  // Tugas aktif yang lewat janji (outcome terakhir) atau terbuka >= 7 hari
  // sejak dikirim — daftar tindak lanjut bidan minggu ini, termasuk tugas
  // yang masih berjalan dari siklus lama.
  const aged_tasks = db
    .query(
      `
    SELECT t.id AS task_id, t.status, t.priority_score, t.assigned_at,
           c.child_name, c.child_alias, c.mother_name, c.rt_rw,
           u.display_name AS kader_label, sc.period_label AS cycle_period_label,
           o.promised_date, o.outcome_code AS last_outcome_code, o.reported_at AS last_outcome_at
    FROM visit_tasks t
    JOIN scan_cycles sc ON sc.id = t.cycle_id
    JOIN children c ON c.id = t.child_id
    JOIN users u ON u.id = t.assigned_kader_id
    LEFT JOIN visit_outcomes o ON o.id = (
      SELECT id FROM visit_outcomes WHERE task_id = t.id ORDER BY reported_at DESC, created_at DESC LIMIT 1)
    WHERE t.posyandu_id = ?
      AND ${LIVE_EVALUATION_SCOPE}
      AND t.status IN ('ASSIGNED','IN_PROGRESS','RESCHEDULED')
      AND (
        (o.promised_date IS NOT NULL AND o.promised_date < date('now'))
        OR date(COALESCE(t.assigned_at, t.created_at)) <= date('now','-7 days')
      )
    ORDER BY COALESCE(o.promised_date, t.assigned_at, t.created_at) ASC
    LIMIT 20`,
    )
    .all(...(scopeParams as any[])) as any[];
  return { counts, outcomes, absence_reasons, aged_tasks };
}

/**
 * Outcome per tugas dalam cakupan evaluasi bidan (siklus terakhir +
 * tugas hidup siklus lama), dengan label periode siklus asal.
 */
export function listTaskOutcomesAcrossLiveTasks(
  posyanduId: string,
  latestCycleId: string,
): any[] {
  return db
    .query(
      `
    SELECT t.id AS task_id, t.status, t.priority_score, t.reason_flags,
           c.child_name, c.child_alias, c.sex, c.mother_name, c.rt_rw, c.date_of_birth,
           sc.period_label,
           o.outcome_code, o.notes, o.absence_reason, o.promised_date, o.weight_kg, o.reported_at,
           u.display_name AS kader_label
    FROM visit_outcomes o
    JOIN visit_tasks t ON t.id = o.task_id
    JOIN scan_cycles sc ON sc.id = t.cycle_id
    JOIN children c ON c.id = t.child_id
    JOIN users u ON u.id = t.assigned_kader_id
    WHERE t.posyandu_id = ? AND ${LIVE_EVALUATION_SCOPE}
    ORDER BY o.reported_at DESC`,
    )
    .all(posyanduId, latestCycleId, latestCycleId) as any[];
}

/**
 * Verifikasi realisasi outcome siklus sebelumnya terhadap impor siklus
 * berjalan: outcome “akan dibawa” terbukti bila ada penimbangan pada
 * periode berjalan; outcome “imunisasi dijadwalkan” terbukti bila ada
 * imunisasi GIVEN setelah outcome dicatat. Ini bukti dari catatan sumber
 * bulan berikutnya, bukan klaim baru sistem.
 */
export function listRealizationChecks(posyanduId: string): {
  previous_period: string | null;
  current_period: string | null;
  checks: any[];
} {
  const cycles = db
    .query(
      `SELECT id, period_label FROM scan_cycles WHERE posyandu_id = ? ORDER BY period_label DESC, created_at DESC LIMIT 2`,
    )
    .all(posyanduId) as Array<{ id: string; period_label: string }>;
  const current = cycles[0] ?? null;
  const previous = cycles[1] ?? null;
  if (!current || !previous || previous.period_label >= current.period_label) {
    return {
      previous_period: previous?.period_label ?? null,
      current_period: current?.period_label ?? null,
      checks: [],
    };
  }
  const rows = db
    .query(
      `
    SELECT t.id AS task_id, c.id AS child_id, c.child_name, c.child_alias,
           c.mother_name, c.rt_rw,
           o.outcome_code, o.promised_date, o.reported_at,
           u.display_name AS kader_label
    FROM visit_tasks t
    JOIN children c ON c.id = t.child_id
    JOIN users u ON u.id = t.assigned_kader_id
    JOIN visit_outcomes o ON o.id = (
      SELECT id FROM visit_outcomes WHERE task_id = t.id ORDER BY reported_at DESC, created_at DESC LIMIT 1)
    WHERE t.cycle_id = ? AND t.status = 'COMPLETED'
      AND o.outcome_code IN ('VISITED_BRING_CHILD','VISITED_IMMUNIZATION_SCHEDULE','RESCHEDULE_PARENT_CHOICE')
    ORDER BY o.reported_at DESC`,
    )
    .all(previous.id) as any[];

  const checks = rows.map((r) => {
    let evidence: string | null = null;
    if (r.outcome_code === "VISITED_IMMUNIZATION_SCHEDULE") {
      const imm = db
        .query(
          `SELECT antigen, date_given FROM immunizations
           WHERE child_id = ? AND dose_status = 'GIVEN' AND date_given IS NOT NULL
             AND date_given >= date(?)
           ORDER BY date_given ASC LIMIT 1`,
        )
        .get(r.child_id, r.reported_at) as any;
      if (imm)
        evidence = `${imm.antigen} diberikan ${String(imm.date_given).slice(0, 10)}`;
    } else {
      const meas = db
        .query(
          `SELECT measured_date, weight_kg FROM measurements
           WHERE child_id = ? AND period_label = ?
           ORDER BY measured_date ASC LIMIT 1`,
        )
        .get(r.child_id, current.period_label) as any;
      if (meas)
        evidence = `Ditimbang ${String(meas.measured_date).slice(0, 10)}: ${meas.weight_kg} kg`;
    }
    return { ...r, realized: Boolean(evidence), evidence };
  });
  return {
    previous_period: previous.period_label,
    current_period: current.period_label,
    checks,
  };
}

export interface CycleExportDbRow {
  child_alias: string;
  rt_rw: string;
  dasawisma: string | null;
  kader_label: string | null;
  reason_flags: string;
  priority_score: number;
  task_status: string;
  outcome_code: string | null;
  outcome_at: string | null;
  referral_status: string | null;
  referral_reason: string | null;
}

/**
 * Baris ekspor hasil kunjungan satu siklus (Tahap 6), terurut tetap
 * (RT → alias → tugas dibuat) agar file idempoten. Outcome & rujukan
 * adalah yang terbaru per tugas/anak; rujukan dicocokkan per siklus+anak
 * karena rujukan kandidat pindaian tidak selalu punya source_task_id.
 */
export function listCycleExportRows(
  cycleId: string,
  posyanduId: string,
): CycleExportDbRow[] {
  return db
    .query(
      `
    SELECT c.child_alias, c.rt_rw, c.dasawisma,
           u.display_name AS kader_label,
           t.reason_flags, t.priority_score, t.status AS task_status,
           o.outcome_code, o.reported_at AS outcome_at,
           r.status AS referral_status, r.reason AS referral_reason
    FROM visit_tasks t
    JOIN children c ON c.id = t.child_id
    JOIN users u ON u.id = t.assigned_kader_id
    LEFT JOIN visit_outcomes o ON o.id = (
      SELECT id FROM visit_outcomes WHERE task_id = t.id
      ORDER BY reported_at DESC, created_at DESC LIMIT 1)
    LEFT JOIN referrals r ON r.id = (
      SELECT id FROM referrals
      WHERE cycle_id = t.cycle_id AND child_id = t.child_id AND posyandu_id = t.posyandu_id
      ORDER BY created_at DESC LIMIT 1)
    WHERE t.cycle_id = ? AND t.posyandu_id = ?
    ORDER BY c.rt_rw ASC, c.child_alias ASC, t.created_at ASC`,
    )
    .all(cycleId, posyanduId) as CycleExportDbRow[];
}
