import { db, json, uuid } from "@server/infrastructure/db";

export interface AuditInput {
  posyandu_id?: string | null;
  actor_type: string;
  actor_id?: string | null;
  entity_type: string;
  entity_id?: string | null;
  action: string;
  tool_name?: string | null;
  payload?: unknown;
  decision_reason?: string | null;
}

/** Audit bersifat append-only di level aplikasi: tidak ada fungsi update/delete. */
export interface AuditRow {
  id: string;
  actor_type: string;
  actor_id: string | null;
  entity_type: string;
  entity_id: string | null;
  action: string;
  tool_name: string | null;
  decision_reason: string | null;
  created_at: string;
}

/** Total jejak audit satu workspace (label "dari N riwayat" di UI). */
export function countAudit(posyanduId: string): number {
  const row = db
    .query(`SELECT COUNT(*) AS n FROM audit_logs WHERE posyandu_id = ?`)
    .get(posyanduId) as { n: number } | null;
  return row?.n ?? 0;
}

/** Baca jejak audit terbaru satu workspace (untuk halaman Jejak Agen). */
export function listRecentAudit(posyanduId: string, limit = 10): AuditRow[] {
  return db
    .query(
      `SELECT id, actor_type, actor_id, entity_type, entity_id, action, tool_name, decision_reason, created_at
     FROM audit_logs WHERE posyandu_id = ? ORDER BY created_at DESC LIMIT ?`,
    )
    .all(posyanduId, limit) as AuditRow[];
}

export function audit(input: AuditInput): void {
  db.query(
    `INSERT INTO audit_logs (id, posyandu_id, actor_type, actor_id, entity_type, entity_id, action, tool_name, payload_snapshot, decision_reason)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    uuid(),
    input.posyandu_id ?? null,
    input.actor_type,
    input.actor_id ?? null,
    input.entity_type,
    input.entity_id ?? null,
    input.action,
    input.tool_name ?? null,
    json(input.payload ?? {}),
    input.decision_reason ?? null,
  );
}
