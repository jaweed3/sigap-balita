import { db } from "../../infrastructure/db";

export function getReferralByTaskId(taskId: string, posyanduId: string): any {
  return (
    db
      .query(
        `
    SELECT * FROM referrals WHERE source_task_id = ? AND posyandu_id = ? ORDER BY created_at DESC LIMIT 1`,
      )
      .get(taskId, posyanduId) ?? null
  );
}

export function listReferralsForCycle(cycleId: string): any[] {
  return db
    .query(
      `
    SELECT r.*, c.child_alias, c.child_name, c.sex, c.mother_name, c.rt_rw, c.date_of_birth
    FROM referrals r
    JOIN children c ON c.id = r.child_id
    WHERE r.cycle_id = ? ORDER BY r.created_at DESC`,
    )
    .all(cycleId) as any[];
}

export function getReferral(id: string, posyanduId: string): any {
  return db
    .query(`SELECT * FROM referrals WHERE id = ? AND posyandu_id = ?`)
    .get(id, posyanduId);
}

/** Transisi status rujukan generik (langkah 2–4 alur rujukan). */
export function updateReferralStatus(
  id: string,
  posyanduId: string,
  status: string,
  fields: {
    decided_by?: string;
    decided_at?: string;
    sent_at?: string;
    resolution_notes?: string | null;
  } = {},
): void {
  const sets = ["status = ?", "updated_at = ?"];
  const values: unknown[] = [status, new Date().toISOString()];
  for (const [col, val] of Object.entries(fields)) {
    if (val !== undefined) {
      sets.push(`${col} = ?`);
      values.push(val);
    }
  }
  db.query(
    `UPDATE referrals SET ${sets.join(", ")} WHERE id = ? AND posyandu_id = ?`,
  ).run(...(values as any[]), id, posyanduId);
}

export function insertReferral(r: {
  id: string;
  posyandu_id: string;
  cycle_id: string | null;
  child_id: string;
  source_task_id: string | null;
  reason: string;
  status: string;
  created_at: string;
  updated_at: string;
}): void {
  db.query(
    `INSERT INTO referrals (id, posyandu_id, cycle_id, child_id, source_task_id, reason, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    r.id,
    r.posyandu_id,
    r.cycle_id,
    r.child_id,
    r.source_task_id,
    r.reason,
    r.status,
    r.created_at,
    r.updated_at,
  );
}

export function decideReferral(
  id: string,
  posyanduId: string,
  status: string,
  decidedBy: string,
  at: string,
): void {
  db.query(
    `UPDATE referrals SET status = ?, decided_by = ?, decided_at = ?, updated_at = ? WHERE id = ? AND posyandu_id = ?`,
  ).run(status, decidedBy, at, at, id, posyanduId);
}
