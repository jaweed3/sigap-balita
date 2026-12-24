import { db } from "@server/infrastructure/db";
import { emitRegisterDraft } from "@server/infrastructure/registerDraftEvents";

/**
 * Dedupe pesan WA masuk berdasarkan id pesan transport (Baileys messageId).
 * Mengembalikan false bila pesan yang sama pernah diproses — pemanggil
 * harus berhenti (tidak mencatat ulang, tidak membalas ulang).
 */
export function tryInsertInbound(input: {
  messageId: string;
  posyanduId: string | null;
  phone: string;
  body: string;
  taskId: string | null;
  intent: string;
  createdAt: string;
}): boolean {
  const r = db
    .query(
      `INSERT OR IGNORE INTO wa_inbound (message_id, posyandu_id, phone, body, task_id, intent, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      input.messageId,
      input.posyanduId,
      input.phone,
      input.body,
      input.taskId,
      input.intent,
      input.createdAt,
    ) as any;
  return Number(r.changes) > 0;
}

/** Hitung pesan masuk per nomor+posyandu sejak `sinceIso` untuk intent tertentu (limit tanya bot). */
export function countInboundIntentsSince(input: {
  phone: string;
  posyanduId: string;
  sinceIso: string;
  intents: readonly string[];
}): number {
  if (input.intents.length === 0) return 0;
  const placeholders = input.intents.map(() => "?").join(", ");
  const row = db
    .query(
      `SELECT COUNT(*) AS n FROM wa_inbound
       WHERE phone = ? AND posyandu_id = ? AND created_at >= ? AND intent IN (${placeholders})`,
    )
    .get(input.phone, input.posyanduId, input.sinceIso, ...input.intents) as {
    n: number;
  } | null;
  return Number(row?.n ?? 0);
}

export interface WaConversation {
  phone: string;
  posyandu_id: string | null;
  child_id: string | null;
  draft_json: string | null;
  forward_greeted_at: string | null;
  updated_at: string;
}

/** Memori percakapan bot per nomor ibu: balita yang sedang dipilih. */
export function getConversation(phone: string): WaConversation | null {
  return (
    (db
      .query(`SELECT * FROM wa_conversations WHERE phone = ?`)
      .get(phone) as WaConversation | null) ?? null
  );
}

export function upsertConversation(
  phone: string,
  posyanduId: string | null,
  childId: string | null,
  nowIso: string,
): void {
  db.query(
    `INSERT INTO wa_conversations (phone, posyandu_id, child_id, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(phone) DO UPDATE SET posyandu_id = excluded.posyandu_id, child_id = excluded.child_id, updated_at = excluded.updated_at`,
  ).run(phone, posyanduId, childId, nowIso);
}

/**
 * Simpan/batalkan draf data register yang sedang menunggu klarifikasi ibu.
 * child_id (pilihan balita) tidak disentuh agar alur bot lain tidak rusak.
 */
export function setConversationDraft(
  phone: string,
  posyanduId: string | null,
  draftJson: string | null,
  nowIso: string,
): void {
  db.query(
    `INSERT INTO wa_conversations (phone, posyandu_id, child_id, draft_json, updated_at) VALUES (?, ?, NULL, ?, ?)
     ON CONFLICT(phone) DO UPDATE SET posyandu_id = excluded.posyandu_id, draft_json = excluded.draft_json, updated_at = excluded.updated_at`,
  ).run(phone, posyanduId, draftJson, nowIso);
  // Push ke modal bidan yang sedang menunggu balasan ibu (SSE); tanpa
  // pendengar aktif ini no-op murah.
  emitRegisterDraft(phone);
}

/** Tandai balasan terima-kasih pertama sudah dikirim ke nomor ini (sekali saja, selanjutnya senyap). */
export function markForwardGreeted(
  phone: string,
  posyanduId: string | null,
  nowIso: string,
): void {
  db.query(
    `INSERT INTO wa_conversations (phone, posyandu_id, child_id, forward_greeted_at, updated_at) VALUES (?, ?, NULL, ?, ?)
     ON CONFLICT(phone) DO UPDATE SET posyandu_id = excluded.posyandu_id, forward_greeted_at = excluded.forward_greeted_at, updated_at = excluded.updated_at`,
  ).run(phone, posyanduId, nowIso, nowIso);
}
