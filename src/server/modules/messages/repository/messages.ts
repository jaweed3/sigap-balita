import { db, json } from "@server/infrastructure/db";

export interface MessageRecord {
  id: string;
  posyandu_id: string;
  task_id: string | null;
  referral_id?: string | null;
  recipient_type: string;
  recipient_user_id: string | null;
  recipient_pseudonym: string | null;
  recipient_phone?: string | null;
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
      `INSERT OR IGNORE INTO messages (id, posyandu_id, task_id, referral_id, recipient_type, recipient_user_id, recipient_pseudonym, recipient_phone, channel, template_code, rendered_body, status, idempotency_key, sent_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      m.id,
      m.posyandu_id,
      m.task_id,
      m.referral_id ?? null,
      m.recipient_type,
      m.recipient_user_id,
      m.recipient_pseudonym,
      m.recipient_phone ?? null,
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

/**
 * Catat balasan ibu pada pesan pengingat terakhir untuk tugas itu (yang belum dibalas).
 * `body` adalah kata-kata asli ibu (verbatim) — kode klasifikasi saja tidak cukup
 * bagi bidan, mis. "jadwal ulang" tanpa tahu hari apa yang ibu maksud.
 */
export function recordMessageReply(
  taskId: string,
  replyCode: string,
  at: string,
  body?: string | null,
): boolean {
  const replyBody = body?.trim().slice(0, 500) || null;
  const r = db
    .query(
      `UPDATE messages SET reply_code = ?, reply_at = ?, reply_body = COALESCE(?, reply_body)
     WHERE id = (SELECT id FROM messages WHERE task_id = ? AND recipient_type = 'PARENT' AND reply_at IS NULL ORDER BY created_at DESC LIMIT 1)`,
    )
    .run(replyCode, at, replyBody, taskId) as any;
  return Number(r.changes) > 0;
}

/** Timeline pesan satu tugas (keluar + balasan tercatat), kronologis untuk panel kader. */
export function listMessagesByTask(posyanduId: string, taskId: string): any[] {
  return db
    .query(
      `SELECT id, recipient_type, channel, template_code, rendered_body, status, sent_at, reply_code, reply_at, reply_body, created_at
     FROM messages WHERE posyandu_id = ? AND task_id = ? ORDER BY created_at ASC`,
    )
    .all(posyanduId, taskId) as any[];
}

/**
 * Log WA untuk dashboard bidan: terbaru dulu, dengan konteks tugasnya —
 * anak & ibu (via visit_tasks → children), RT/RW, kader penanggung jawab
 * tugas, dan nama kader penerima bila pesan ditujukan ke kader.
 * Tanpa join ini baris log hanya berbunyi "Ke Ibu" tanpa tahu anak siapa.
 */
export function listMessages(posyanduId: string): any[] {
  return db
    .query(
      `SELECT m.*,
              c.id AS child_id, c.child_name, c.child_alias, c.mother_name AS child_mother_name, c.rt_rw,
              t.status AS task_status, t.assigned_kader_id,
              kader.display_name AS kader_name,
              penerima.display_name AS recipient_kader_name
       FROM messages m
       LEFT JOIN visit_tasks t ON t.id = m.task_id
       LEFT JOIN children c ON c.id = t.child_id
       LEFT JOIN users kader ON kader.id = t.assigned_kader_id
       LEFT JOIN users penerima ON penerima.id = m.recipient_user_id
       WHERE m.posyandu_id = ?
       ORDER BY m.created_at DESC
       LIMIT 200`,
    )
    .all(posyanduId) as any[];
}

/**
 * Jumlah pesan perlu perhatian bidan untuk badge sidebar — definisi yang
 * sama dengan `needsAttention` client (waLog.ts): balasan bahaya dari ibu
 * atau pesan yang belum terkirim. Dihitung SQL agar dashboard tidak perlu
 * memuat daftar pesan hanya untuk satu angka. (Dulu badge dihitung dari
 * daftar LIMIT 200; sekarang atas seluruh pesan — lebih akurat.)
 */
export function countWaAttentionMessages(posyanduId: string): number {
  const row = db
    .query(
      `SELECT COUNT(*) AS c FROM messages
       WHERE posyandu_id = ? AND (reply_code = 'DANGER' OR status = 'QUEUED_NOT_SENT')`,
    )
    .get(posyanduId) as { c: number };
  return row.c;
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

export interface QueuedOutboxRow {
  id: string;
  posyandu_id: string;
  task_id: string | null;
  recipient_type: string;
  template_code: string;
  rendered_body: string | null;
  /** Nomor tujuan: kolom outbox, fallback nomor ibu dari tugas (baris lama). */
  phone: string | null;
  created_at: string;
}

/**
 * Pesan WA nyata yang belum terkirim dan menunggu flush (UNIDA-497).
 * Hanya workspace asli — pesan demo tidak pernah masuk jalur ini.
 */
export function listQueuedNotSent(limit = 50): QueuedOutboxRow[] {
  return db
    .query(
      `SELECT m.id, m.posyandu_id, m.task_id, m.recipient_type,
              m.template_code, m.rendered_body, m.created_at,
              COALESCE(m.recipient_phone, c.mother_phone) AS phone
       FROM messages m
       JOIN posyandus p ON p.id = m.posyandu_id AND p.kind = 'real'
       LEFT JOIN visit_tasks t ON t.id = m.task_id
       LEFT JOIN children c ON c.id = t.child_id
       WHERE m.status = 'QUEUED_NOT_SENT' AND m.channel = 'WA_OUTBOX'
       ORDER BY m.created_at ASC
       LIMIT ?`,
    )
    .all(limit) as QueuedOutboxRow[];
}

/** Tandai outbox terkirim; nomor tujuan tidak lagi disimpan sesudahnya. */
export function markMessageSent(id: string, sentAt: string): void {
  db.query(
    `UPDATE messages SET status = 'SENT', channel = 'WHATSAPP_BAILEYS',
            sent_at = ?, recipient_phone = NULL
     WHERE id = ? AND status = 'QUEUED_NOT_SENT'`,
  ).run(sentAt, id);
}

/** Jumlah pesan WA belum terkirim (readiness/badge jujur). */
export function countQueuedNotSent(): number {
  const row = db
    .query(
      `SELECT COUNT(*) AS c FROM messages m
       JOIN posyandus p ON p.id = m.posyandu_id AND p.kind = 'real'
       WHERE m.status = 'QUEUED_NOT_SENT' AND m.channel = 'WA_OUTBOX'`,
    )
    .get() as { c: number };
  return row.c;
}

/** Kunci idempotensi yang sudah tercatat (preview pre-reminder exact). */
export function existingIdempotencyKeys(keys: string[]): Set<string> {
  if (keys.length === 0) return new Set();
  const rows = db
    .query(
      `SELECT idempotency_key FROM messages
       WHERE idempotency_key IN (${keys.map(() => "?").join(", ")})`,
    )
    .all(...(keys as never[])) as { idempotency_key: string }[];
  return new Set(rows.map((r) => r.idempotency_key));
}
