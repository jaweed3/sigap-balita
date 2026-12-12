/**
 * Logika murni panel log WA bidan: klasifikasi pesan (perlu perhatian /
 * belum dibalas / sudah dibalas), label jenis pesan, pencarian, dan
 * pengelompokan per hari. Tampilan ada di WaLogPanel.tsx.
 *
 * Definisi fungsi log untuk bidan ada dua: (1) pengecualian yang perlu
 * ditindaklanjuti, (2) arsip audit yang bisa dicari. Bukan daftar chat
 * untuk dibaca dari atas ke bawah.
 */

export type WaLogFilter = "all" | "attention" | "unreplied" | "replied";

/** Baris pesan dari GET /api/summary (join messages × tasks × children). */
export interface WaLogMessage {
  id?: string;
  task_id?: string | null;
  recipient_type?: string | null;
  recipient_pseudonym?: string | null;
  recipient_kader_name?: string | null;
  template_code?: string | null;
  rendered_body?: string | null;
  channel?: string | null;
  status?: string | null;
  sent_at?: string | Date | null;
  created_at?: string | Date | null;
  reply_code?: string | null;
  reply_at?: string | Date | null;
  reply_body?: string | null;
  child_name?: string | null;
  mother_name?: string | null;
  child_mother_name?: string | null;
  rt_rw?: string | null;
  kader_name?: string | null;
}

export function messageTime(m: WaLogMessage): string {
  return String(m.sent_at ?? m.created_at ?? "");
}

export function isDangerReply(m: WaLogMessage): boolean {
  return m.reply_code === "DANGER";
}

/** Pesan tercatat di outbox Baileys tetapi belum terkirim ke WA mana pun. */
export function isNotSent(m: WaLogMessage): boolean {
  return m.status === "QUEUED_NOT_SENT";
}

/** Perlu perhatian bidan: tanda bahaya dari ibu, atau pesan gagal terkirim. */
export function needsAttention(m: WaLogMessage): boolean {
  return isDangerReply(m) || isNotSent(m);
}

/**
 * Template ke ibu yang memang menunggu balasan. Balasan otomatis bot dan
 * tindak lanjut tidak dihitung "belum dibalas" — balasan ibu atas keduanya
 * tetap tercatat lewat reply_code bila ada.
 */
const EXPECTED_REPLY_TEMPLATES = new Set([
  "REMINDER_PARENT",
  "REGISTER_INVITE",
]);

export function expectsReply(m: WaLogMessage): boolean {
  return (
    m.recipient_type === "PARENT" &&
    EXPECTED_REPLY_TEMPLATES.has(m.template_code ?? "") &&
    !isNotSent(m)
  );
}

export function isUnreplied(m: WaLogMessage): boolean {
  return expectsReply(m) && !m.reply_code;
}

export function isReplied(m: WaLogMessage): boolean {
  return Boolean(m.reply_code);
}

export function matchesFilter(m: WaLogMessage, filter: WaLogFilter): boolean {
  switch (filter) {
    case "attention":
      return needsAttention(m);
    case "unreplied":
      return isUnreplied(m);
    case "replied":
      return isReplied(m);
    default:
      return true;
  }
}

export interface WaLogCounts {
  all: number;
  attention: number;
  unreplied: number;
  replied: number;
}

export function waLogCounts(messages: WaLogMessage[]): WaLogCounts {
  const counts: WaLogCounts = {
    all: messages.length,
    attention: 0,
    unreplied: 0,
    replied: 0,
  };
  for (const m of messages) {
    if (needsAttention(m)) counts.attention++;
    if (isUnreplied(m)) counts.unreplied++;
    if (isReplied(m)) counts.replied++;
  }
  return counts;
}

/** Jumlah yang perlu perhatian bidan — isi badge sidebar Evaluasi & WA. */
export function countWaAttention(messages: WaLogMessage[]): number {
  return messages.reduce((n, m) => (needsAttention(m) ? n + 1 : n), 0);
}

const TEMPLATE_LABELS: Record<string, string> = {
  TASK_ASSIGNED: "Tugas ke kader",
  REMINDER_PARENT: "Pengingat kunjungan ke ibu",
  PRE_REMINDER_PARENT: "Pengingat hari posyandu ke ibu",
  FOLLOWUP_PARENT: "Tindak lanjut ke ibu",
  REGISTER_INVITE: "Undangan pendaftaran",
};

/** Jenis pesan dalam bahasa polos; kode template mentah tidak ditampilkan ke bidan. */
export function templateLabel(code: string | null | undefined): string {
  const c = code ?? "";
  if (TEMPLATE_LABELS[c]) return TEMPLATE_LABELS[c];
  if (c.startsWith("PARENT_REPLY_")) return "Balasan otomatis bot";
  if (c.startsWith("REGISTER_")) return "Pendaftaran via WA";
  return "Pesan WhatsApp";
}

export interface WaDeliveryStatus {
  label: string;
  tone: "teal" | "amber" | "grey";
}

/**
 * Status kirim berbahasa polos. QUEUED_NOT_SENT (gagal terkirim sungguhan
 * di jalur Baileys) sengaja dibedakan dari QUEUED_SIMULATED (mode demo):
 * yang pertama perlu ditindaklanjuti, yang kedua hanya catatan.
 */
export function deliveryStatus(m: WaLogMessage): WaDeliveryStatus {
  if (isNotSent(m)) return { label: "Belum terkirim", tone: "amber" };
  if (m.status === "QUEUED_SIMULATED") {
    return { label: "Tercatat (simulasi)", tone: "grey" };
  }
  if (m.status === "SENT" || m.channel === "WHATSAPP_BAILEYS") {
    return { label: "Terkirim via WhatsApp", tone: "teal" };
  }
  return { label: "Tercatat (simulasi)", tone: "grey" };
}

function searchableText(m: WaLogMessage): string {
  return [
    m.recipient_pseudonym,
    m.child_mother_name,
    m.child_name,
    m.rt_rw,
    m.kader_name,
    m.recipient_kader_name,
    templateLabel(m.template_code),
    m.rendered_body,
    m.reply_body,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

export function filterWaMessages(
  messages: WaLogMessage[],
  filter: WaLogFilter,
  query: string,
): WaLogMessage[] {
  const q = query.trim().toLowerCase();
  return messages.filter(
    (m) => matchesFilter(m, filter) && (!q || searchableText(m).includes(q)),
  );
}

export interface WaDayGroup {
  key: string;
  label: string;
  items: WaLogMessage[];
}

function dayKey(d: Date): string {
  const y = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, "0");
  const da = String(d.getDate()).padStart(2, "0");
  return `${y}-${mo}-${da}`;
}

function dayLabel(d: Date, todayKey: string, yesterdayKey: string): string {
  const key = dayKey(d);
  const fmt = new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(d);
  if (key === todayKey) return `Hari ini · ${fmt}`;
  if (key === yesterdayKey) return `Kemarin · ${fmt}`;
  return fmt;
}

/** Kelompokkan per hari lokal; urutan grup & isi mengikuti urutan input (terbaru dulu). */
export function groupWaMessagesByDay(
  messages: WaLogMessage[],
  now: Date = new Date(),
): WaDayGroup[] {
  const todayKey = dayKey(now);
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const yesterdayKey = dayKey(yesterday);
  const groups = new Map<string, WaDayGroup>();
  for (const m of messages) {
    const raw = messageTime(m);
    const d = raw ? new Date(raw) : new Date(NaN);
    const key = Number.isNaN(d.getTime()) ? "unknown" : dayKey(d);
    const label = Number.isNaN(d.getTime())
      ? "Waktu tidak tercatat"
      : dayLabel(d, todayKey, yesterdayKey);
    let g = groups.get(key);
    if (!g) {
      g = { key, label, items: [] };
      groups.set(key, g);
    }
    g.items.push(m);
  }
  return [...groups.values()];
}
