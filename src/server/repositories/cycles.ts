import { db, json } from "../infrastructure/db";

export interface ScanCycleRow {
  id: string; posyandu_id: string; import_run_id: string; agent_run_id: string | null;
  period_label: string; status: string; summary: string;
  approved_by: string | null; approved_at: string | null; dispatched_at: string | null;
  closed_by: string | null; closed_at: string | null; created_at: string;
}

export function latestCycle(posyanduId: string): ScanCycleRow | null {
  return (db.query(`SELECT * FROM scan_cycles WHERE posyandu_id = ? ORDER BY created_at DESC LIMIT 1`).get(posyanduId) as ScanCycleRow | null) ?? null;
}

export function getCycle(id: string, posyanduId: string): ScanCycleRow | null {
  return (db.query(`SELECT * FROM scan_cycles WHERE id = ? AND posyandu_id = ?`).get(id, posyanduId) as ScanCycleRow | null) ?? null;
}

export function insertCycle(c: Omit<ScanCycleRow, "approved_by" | "approved_at" | "dispatched_at" | "closed_by" | "closed_at">): void {
  db.query(
    `INSERT INTO scan_cycles (id, posyandu_id, import_run_id, agent_run_id, period_label, status, summary, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(c.id, c.posyandu_id, c.import_run_id, c.agent_run_id, c.period_label, c.status, c.summary, c.created_at);
}

export function setCycleAgentRun(cycleId: string, agentRunId: string): void {
  db.query(`UPDATE scan_cycles SET agent_run_id = ? WHERE id = ?`).run(agentRunId, cycleId);
}

export function setAgentRunCycle(agentRunId: string, cycleId: string): void {
  db.query(`UPDATE agent_runs SET scan_cycle_id = ? WHERE id = ?`).run(cycleId, agentRunId);
}

export function insertAgentRun(r: Record<string, unknown>): void {
  const cols = ["id", "posyandu_id", "import_run_id", "scan_cycle_id", "triggered_by_type", "triggered_by_user_id", "status", "mode", "provider", "model", "input_summary", "output_summary", "error_message", "started_at", "finished_at", "created_at"];
  const values = cols.map((c) => (c === "input_summary" || c === "output_summary" ? json(r[c] ?? {}) : r[c] ?? null));
  db.query(`INSERT INTO agent_runs (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`).run(...(values as any[]));
}

export function getAgentRun(id: string): any {
  return db.query(`SELECT * FROM agent_runs WHERE id = ?`).get(id);
}

export function insertToolCall(t: {
  id: string; agent_run_id: string; step_no: number; tool_name: string; status: string;
  input_redacted: unknown; output_summary: unknown; duration_ms: number | null; created_at: string;
}): void {
  db.query(
    `INSERT INTO tool_calls (id, agent_run_id, step_no, tool_name, status, input_redacted, output_summary, duration_ms, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(t.id, t.agent_run_id, t.step_no, t.tool_name, t.status, json(t.input_redacted), json(t.output_summary), t.duration_ms, t.created_at);
}

export function listToolCalls(agentRunId: string): any[] {
  return db.query(`SELECT * FROM tool_calls WHERE agent_run_id = ? ORDER BY step_no`).all(agentRunId) as any[];
}

export function insertTask(t: {
  id: string; posyandu_id: string; cycle_id: string; child_id: string; assigned_kader_id: string;
  reason_flags: unknown; priority_score: number; status: string; created_at: string; updated_at: string;
}): void {
  db.query(
    `INSERT INTO visit_tasks (id, posyandu_id, cycle_id, child_id, assigned_kader_id, reason_flags, priority_score, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(t.id, t.posyandu_id, t.cycle_id, t.child_id, t.assigned_kader_id, json(t.reason_flags), t.priority_score, t.status, t.created_at, t.updated_at);
}

export function listTasksForCycle(cycleId: string): any[] {
  return db.query(`
    SELECT t.*, c.child_alias, c.child_name, c.sex, c.rt_rw, c.mother_name, c.date_of_birth
    FROM visit_tasks t JOIN children c ON c.id = t.child_id
    WHERE t.cycle_id = ? ORDER BY t.priority_score DESC`).all(cycleId) as any[];
}

export function listKaderTasks(kaderId: string, posyanduId: string): any[] {
  return db.query(`
    SELECT t.*, c.child_alias, c.child_name, c.sex, c.rt_rw, c.mother_name, c.mother_phone, c.date_of_birth, c.has_kia_book,
           o.outcome_code, o.notes AS outcome_notes_saved
    FROM visit_tasks t
    JOIN children c ON c.id = t.child_id
    LEFT JOIN visit_outcomes o ON o.task_id = t.id
    WHERE t.assigned_kader_id = ?
      AND t.cycle_id = (SELECT id FROM scan_cycles WHERE posyandu_id = ? ORDER BY created_at DESC LIMIT 1)
      AND t.status IN ('ASSIGNED', 'IN_PROGRESS', 'COMPLETED', 'ESCALATED', 'RESCHEDULED', 'CLOSED')
    ORDER BY
      CASE t.status WHEN 'IN_PROGRESS' THEN 0 WHEN 'ASSIGNED' THEN 1 WHEN 'RESCHEDULED' THEN 2 WHEN 'ESCALATED' THEN 3 ELSE 4 END,
      t.priority_score DESC`).all(kaderId, posyanduId) as any[];
}

export function getTask(id: string, posyanduId: string): any {
  return db.query(`SELECT * FROM visit_tasks WHERE id = ? AND posyandu_id = ?`).get(id, posyanduId);
}

export function listApprovedTasks(cycleId: string): any[] {
  return db.query(`
    SELECT t.*, c.child_alias, c.child_name, c.mother_name, c.mother_phone, c.rt_rw
    FROM visit_tasks t JOIN children c ON c.id = t.child_id
    WHERE t.cycle_id = ? AND t.status = 'APPROVED'`).all(cycleId) as any[];
}

/** Tugas terbaru milik satu balita (bot WA: tugas balita yang sedang dipilih ibu). */
export function findLatestTaskByChild(childId: string, posyanduId: string): any {
  return db.query(
    `SELECT * FROM visit_tasks WHERE child_id = ? AND posyandu_id = ? ORDER BY created_at DESC LIMIT 1`
  ).get(childId, posyanduId);
}

/** Tugas terbaru milik balita dengan nomor WA ibu ini (jembatan balasan masuk Baileys). */
export function findLatestTaskByMotherPhone(phone: string, posyanduId: string): any {
  return db.query(`
    SELECT t.* FROM visit_tasks t JOIN children c ON c.id = t.child_id
    WHERE c.mother_phone = ? AND t.posyandu_id = ?
    ORDER BY t.created_at DESC LIMIT 1`).get(phone, posyanduId);
}

export function listReferralsForCycle(cycleId: string): any[] {
  return db.query(`
    SELECT r.*, c.child_alias, c.child_name, c.sex, c.mother_name, c.rt_rw, c.date_of_birth
    FROM referrals r
    JOIN children c ON c.id = r.child_id
    WHERE r.cycle_id = ? ORDER BY r.created_at DESC`).all(cycleId) as any[];
}

export function getReferral(id: string, posyanduId: string): any {
  return db.query(`SELECT * FROM referrals WHERE id = ? AND posyandu_id = ?`).get(id, posyanduId);
}

/** Transisi status rujukan generik (langkah 2–4 alur rujukan). */
export function updateReferralStatus(
  id: string, posyanduId: string, status: string,
  fields: { decided_by?: string; decided_at?: string; sent_at?: string; resolution_notes?: string | null } = {}
): void {
  const sets = ["status = ?", "updated_at = ?"];
  const values: unknown[] = [status, new Date().toISOString()];
  for (const [col, val] of Object.entries(fields)) {
    if (val !== undefined) { sets.push(`${col} = ?`); values.push(val); }
  }
  db.query(`UPDATE referrals SET ${sets.join(", ")} WHERE id = ? AND posyandu_id = ?`).run(...(values as any[]), id, posyanduId);
}

export function insertReferral(r: {
  id: string; posyandu_id: string; cycle_id: string | null; child_id: string; source_task_id: string | null;
  reason: string; status: string; created_at: string; updated_at: string;
}): void {
  db.query(
    `INSERT INTO referrals (id, posyandu_id, cycle_id, child_id, source_task_id, reason, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(r.id, r.posyandu_id, r.cycle_id, r.child_id, r.source_task_id, r.reason, r.status, r.created_at, r.updated_at);
}

export function updateTaskStatus(id: string, status: string, fields: Record<string, unknown> = {}): void {
  const cols = Object.keys(fields);
  const sets = ["status = ?", ...cols.map((c) => `${c} = ?`), "version = version + 1", "updated_at = ?"];
  db.query(`UPDATE visit_tasks SET ${sets.join(", ")} WHERE id = ?`).run(...([status, ...cols.map((c) => fields[c]), new Date().toISOString(), id] as any[]));
}

export function updateCycleStatus(id: string, status: string, fields: Record<string, unknown> = {}): void {
  const cols = Object.keys(fields);
  const sets = ["status = ?", ...cols.map((c) => `${c} = ?`), "updated_at = COALESCE(updated_at, datetime('now'))"];
  // scan_cycles tidak memiliki updated_at di skema Postgres; di SQLite kolom sama tidak ada —
  // jadi hanya kolom status + field yang diberikan yang diperbarui.
  const realSets = sets.slice(0, -1);
  db.query(`UPDATE scan_cycles SET ${realSets.length ? realSets.join(", ") : "status = status"} WHERE id = ?`).run(...([status, ...cols.map((c) => fields[c]), id] as any[]));
}

export function getOutcomeByMutation(clientMutationId: string): any {
  return db.query(`SELECT * FROM visit_outcomes WHERE client_mutation_id = ?`).get(clientMutationId);
}

export function insertOutcome(o: {
  id: string; task_id: string; posyandu_id: string; reported_by: string; outcome_code: string;
  notes: string | null; client_mutation_id: string; reported_at: string; created_at: string;
}): void {
  db.query(
    `INSERT INTO visit_outcomes (id, task_id, posyandu_id, reported_by, outcome_code, notes, client_mutation_id, reported_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(o.id, o.task_id, o.posyandu_id, o.reported_by, o.outcome_code, o.notes, o.client_mutation_id, o.reported_at, o.created_at);
}

export function decideReferral(id: string, posyanduId: string, status: string, decidedBy: string, at: string): void {
  db.query(`UPDATE referrals SET status = ?, decided_by = ?, decided_at = ?, updated_at = ? WHERE id = ? AND posyandu_id = ?`)
    .run(status, decidedBy, at, at, id, posyanduId);
}

export function closeCompletedTasks(cycleId: string, closedBy: string, at: string): void {
  db.query(`UPDATE visit_tasks SET status = 'CLOSED', closed_by = ?, closed_at = ?, version = version + 1, updated_at = ? WHERE cycle_id = ? AND status IN ('COMPLETED','RESCHEDULED')`)
    .run(closedBy, at, at, cycleId);
}

export function evaluationCounts(cycleId: string): { counts: any[]; outcomes: any[] } {
  const counts = db.query(`SELECT status, COUNT(*) AS n FROM visit_tasks WHERE cycle_id = ? GROUP BY status`).all(cycleId);
  const outcomes = db.query(`
    SELECT o.outcome_code, COUNT(*) AS n FROM visit_outcomes o
    JOIN visit_tasks t ON t.id = o.task_id WHERE t.cycle_id = ? GROUP BY o.outcome_code`).all(cycleId);
  return { counts, outcomes };
}

/** Siklus-siklus terbaru satu posyandu (untuk before–after ringkasan eksekutif agen). */
export function listCycles(posyanduId: string, limit = 2): ScanCycleRow[] {
  return db.query(`SELECT * FROM scan_cycles WHERE posyandu_id = ? ORDER BY created_at DESC LIMIT ?`).all(posyanduId, limit) as ScanCycleRow[];
}

/** Hasil kunjungan per tugas siklus ini (untuk draf tindak lanjut di Evaluasi). */
export function listTaskOutcomes(cycleId: string): any[] {
  return db.query(`
    SELECT t.id AS task_id, t.status, t.priority_score, t.reason_flags,
           c.child_name, c.mother_name, c.rt_rw, c.date_of_birth,
           o.outcome_code, o.notes, o.reported_at,
           u.display_name AS kader_label
    FROM visit_outcomes o
    JOIN visit_tasks t ON t.id = o.task_id
    JOIN children c ON c.id = t.child_id
    JOIN users u ON u.id = t.assigned_kader_id
    WHERE t.cycle_id = ? ORDER BY o.reported_at DESC`).all(cycleId) as any[];
}

export function getOutcomeByTaskId(taskId: string): any {
  return db.query(`SELECT * FROM visit_outcomes WHERE task_id = ? ORDER BY created_at DESC LIMIT 1`).get(taskId) ?? null;
}
