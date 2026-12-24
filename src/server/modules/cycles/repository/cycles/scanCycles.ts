import { db } from "@server/infrastructure/db";

export interface ScanCycleRow {
  id: string;
  posyandu_id: string;
  import_run_id: string;
  agent_run_id: string | null;
  period_label: string;
  status: string;
  summary: string;
  approved_by: string | null;
  approved_at: string | null;
  dispatched_at: string | null;
  closed_by: string | null;
  closed_at: string | null;
  created_at: string;
}

export function latestCycle(posyanduId: string): ScanCycleRow | null {
  return (
    (db
      .query(
        `SELECT * FROM scan_cycles WHERE posyandu_id = ? ORDER BY created_at DESC LIMIT 1`,
      )
      .get(posyanduId) as ScanCycleRow | null) ?? null
  );
}

export function getCycle(id: string, posyanduId: string): ScanCycleRow | null {
  return (
    (db
      .query(`SELECT * FROM scan_cycles WHERE id = ? AND posyandu_id = ?`)
      .get(id, posyanduId) as ScanCycleRow | null) ?? null
  );
}

export function insertCycle(
  c: Omit<
    ScanCycleRow,
    "approved_by" | "approved_at" | "dispatched_at" | "closed_by" | "closed_at"
  >,
): void {
  db.query(
    `INSERT INTO scan_cycles (id, posyandu_id, import_run_id, agent_run_id, period_label, status, summary, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    c.id,
    c.posyandu_id,
    c.import_run_id,
    c.agent_run_id,
    c.period_label,
    c.status,
    c.summary,
    c.created_at,
  );
}

export function setCycleAgentRun(cycleId: string, agentRunId: string): void {
  db.query(`UPDATE scan_cycles SET agent_run_id = ? WHERE id = ?`).run(
    agentRunId,
    cycleId,
  );
}

export function setAgentRunCycle(agentRunId: string, cycleId: string): void {
  db.query(`UPDATE agent_runs SET scan_cycle_id = ? WHERE id = ?`).run(
    cycleId,
    agentRunId,
  );
}

export function updateCycleStatus(
  id: string,
  status: string,
  fields: Record<string, unknown> = {},
): void {
  const cols = Object.keys(fields);
  const sets = [
    "status = ?",
    ...cols.map((c) => `${c} = ?`),
    "updated_at = COALESCE(updated_at, datetime('now'))",
  ];
  // scan_cycles tidak memiliki updated_at di skema Postgres; di SQLite kolom sama tidak ada —
  // jadi hanya kolom status + field yang diberikan yang diperbarui.
  const realSets = sets.slice(0, -1);
  db.query(
    `UPDATE scan_cycles SET ${realSets.length ? realSets.join(", ") : "status = status"} WHERE id = ?`,
  ).run(...([status, ...cols.map((c) => fields[c]), id] as any[]));
}

/** Siklus-siklus terbaru satu posyandu (untuk before–after ringkasan eksekutif agen). */
export function listCycles(posyanduId: string, limit = 2): ScanCycleRow[] {
  return db
    .query(
      `SELECT * FROM scan_cycles WHERE posyandu_id = ? ORDER BY created_at DESC LIMIT ?`,
    )
    .all(posyanduId, limit) as ScanCycleRow[];
}
