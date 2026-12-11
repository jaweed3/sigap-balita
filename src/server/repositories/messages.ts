import { db, json } from "../infrastructure/db";

export interface MessageRecord {
  id: string;
  posyandu_id: string;
  task_id: string | null;
  referral_id?: string | null;
  recipient_type: string;
  recipient_user_id: string | null;
  recipient_pseudonym: string | null;
  channel?: string;
  template_code: string;
  rendered_body: string | null;
  status: string;
  idempotency_key: string;
  sent_at: string | null;
  created_at: string;
}

/** Insert-or-ignore agar dispatch ulang tidak menghasilkan pesan ganda. */
export function insertMessage(m: MessageRecord): boolean {
  const r = db
    .query(
      `INSERT OR IGNORE INTO messages (id, posyandu_id, task_id, referral_id, recipient_type, recipient_user_id, recipient_pseudonym, channel, template_code, rendered_body, status, idempotency_key, sent_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      m.id,
      m.posyandu_id,
      m.task_id,
      m.referral_id ?? null,
      m.recipient_type,
      m.recipient_user_id,
      m.recipient_pseudonym,
      m.channel ?? "SIMULATED_WHATSAPP",
      m.template_code,
      m.rendered_body,
      m.status,
      m.idempotency_key,
      m.sent_at,
      m.created_at,
    ) as any;
  return Number(r.changes) > 0;
}

/** Catat balasan ibu pada pesan pengingat terakhir untuk tugas itu (yang belum dibalas). */
export function recordMessageReply(
  taskId: string,
  replyCode: string,
  at: string,
): boolean {
  const r = db
    .query(
      `UPDATE messages SET reply_code = ?, reply_at = ?
     WHERE id = (SELECT id FROM messages WHERE task_id = ? AND recipient_type = 'PARENT' AND reply_at IS NULL ORDER BY created_at DESC LIMIT 1)`,
    )
    .run(replyCode, at, taskId) as any;
  return Number(r.changes) > 0;
}

/** Timeline pesan satu tugas (keluar + balasan tercatat), kronologis untuk panel kader. */
export function listMessagesByTask(posyanduId: string, taskId: string): any[] {
  return db
    .query(
      `SELECT id, recipient_type, template_code, rendered_body, status, sent_at, reply_code, reply_at, created_at
     FROM messages WHERE posyandu_id = ? AND task_id = ? ORDER BY created_at ASC`,
    )
    .all(posyanduId, taskId) as any[];
}

export function listMessages(posyanduId: string): MessageRecord[] {
  return db
    .query(
      `SELECT * FROM messages WHERE posyandu_id = ? ORDER BY created_at DESC LIMIT 50`,
    )
    .all(posyanduId) as MessageRecord[];
}

/** Template pernah terkirim ke penerima ini? (untuk balasan terima-kasih sekali saja) */
export function hasSentTemplateTo(
  posyanduId: string,
  templateCode: string,
  recipientPseudonym: string,
): boolean {
  const row = db
    .query(
      `SELECT 1 AS ok FROM messages WHERE posyandu_id = ? AND template_code = ? AND recipient_pseudonym = ? LIMIT 1`,
    )
    .get(posyanduId, templateCode, recipientPseudonym) as { ok: number } | null;
  return Boolean(row?.ok);
}

export { json };
