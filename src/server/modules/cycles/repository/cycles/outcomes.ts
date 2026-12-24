import { db } from "@server/infrastructure/db";

/** Semua upaya outcome untuk satu tugas, kronologis (kunjungan ulang menghasilkan baris baru). */
export function listOutcomesByTask(taskId: string, posyanduId: string): any[] {
  return db
    .query(
      `
    SELECT o.id, o.outcome_code, o.notes, o.absence_reason, o.promised_date, o.weight_kg, o.reported_at, o.reported_by
    FROM visit_outcomes o
    WHERE o.task_id = ? AND o.posyandu_id = ?
    ORDER BY o.reported_at ASC, o.created_at ASC`,
    )
    .all(taskId, posyanduId) as any[];
}

/** Upaya outcome sebelumnya untuk balita yang sama oleh kader ini (konteks kunjungan ulang). */
export function listOutcomesByChildForKader(
  childId: string,
  kaderId: string,
  posyanduId: string,
): any[] {
  return db
    .query(
      `
    SELECT o.id, o.task_id, o.outcome_code, o.notes, o.absence_reason, o.promised_date, o.weight_kg, o.reported_at, t.status AS task_status, sc.period_label
    FROM visit_outcomes o
    JOIN visit_tasks t ON t.id = o.task_id
    JOIN scan_cycles sc ON sc.id = t.cycle_id
    WHERE t.child_id = ? AND t.assigned_kader_id = ? AND o.posyandu_id = ?
    ORDER BY o.reported_at DESC, o.created_at DESC
    LIMIT 10`,
    )
    .all(childId, kaderId, posyanduId) as any[];
}

export function getOutcomeByMutation(clientMutationId: string): any {
  return db
    .query(`SELECT * FROM visit_outcomes WHERE client_mutation_id = ?`)
    .get(clientMutationId);
}

export function insertOutcome(o: {
  id: string;
  task_id: string;
  posyandu_id: string;
  reported_by: string;
  outcome_code: string;
  notes: string | null;
  absence_reason?: string | null;
  promised_date?: string | null;
  weight_kg?: number | null;
  client_mutation_id: string;
  reported_at: string;
  created_at: string;
}): void {
  db.query(
    `INSERT INTO visit_outcomes (id, task_id, posyandu_id, reported_by, outcome_code, notes, absence_reason, promised_date, weight_kg, client_mutation_id, reported_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    o.id,
    o.task_id,
    o.posyandu_id,
    o.reported_by,
    o.outcome_code,
    o.notes,
    o.absence_reason ?? null,
    o.promised_date ?? null,
    o.weight_kg ?? null,
    o.client_mutation_id,
    o.reported_at,
    o.created_at,
  );
}

/** Hasil kunjungan per tugas siklus ini (untuk draf tindak lanjut di Evaluasi). */
export function listTaskOutcomes(cycleId: string): any[] {
  return db
    .query(
      `
    SELECT t.id AS task_id, t.status, t.priority_score, t.reason_flags,
           c.child_name, c.child_alias, c.sex, c.mother_name, c.rt_rw, c.date_of_birth,
           o.outcome_code, o.notes, o.absence_reason, o.promised_date, o.reported_at,
           u.display_name AS kader_label
    FROM visit_outcomes o
    JOIN visit_tasks t ON t.id = o.task_id
    JOIN children c ON c.id = t.child_id
    JOIN users u ON u.id = t.assigned_kader_id
    WHERE t.cycle_id = ? ORDER BY o.reported_at DESC`,
    )
    .all(cycleId) as any[];
}

export function getOutcomeByTaskId(taskId: string): any {
  return (
    db
      .query(
        `SELECT * FROM visit_outcomes WHERE task_id = ? ORDER BY created_at DESC LIMIT 1`,
      )
      .get(taskId) ?? null
  );
}
