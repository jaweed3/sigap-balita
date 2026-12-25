import { db, json } from "@server/infrastructure/db";

export function insertAgentRun(r: Record<string, unknown>): void {
  const cols = [
    "id",
    "posyandu_id",
    "import_run_id",
    "scan_cycle_id",
    "triggered_by_type",
    "triggered_by_user_id",
    "status",
    "mode",
    "provider",
    "model",
    "input_summary",
    "output_summary",
    "error_message",
    "started_at",
    "finished_at",
    "created_at",
  ];
  const values = cols.map((c) =>
    c === "input_summary" || c === "output_summary"
      ? json(r[c] ?? {})
      : (r[c] ?? null),
  );
  db.query(
    `INSERT INTO agent_runs (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`,
  ).run(...(values as any[]));
}

export function getAgentRun(id: string): any {
  return db.query(`SELECT * FROM agent_runs WHERE id = ?`).get(id);
}

export function insertToolCall(t: {
  id: string;
  agent_run_id: string;
  step_no: number;
  tool_name: string;
  status: string;
  input_redacted: unknown;
  output_summary: unknown;
  duration_ms: number | null;
  created_at: string;
}): void {
  db.query(
    `INSERT INTO tool_calls (id, agent_run_id, step_no, tool_name, status, input_redacted, output_summary, duration_ms, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    t.id,
    t.agent_run_id,
    t.step_no,
    t.tool_name,
    t.status,
    json(t.input_redacted),
    json(t.output_summary),
    t.duration_ms,
    t.created_at,
  );
}

export function listToolCalls(agentRunId: string): any[] {
  return db
    .query(`SELECT * FROM tool_calls WHERE agent_run_id = ? ORDER BY step_no`)
    .all(agentRunId) as any[];
}
