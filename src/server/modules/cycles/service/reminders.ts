// Pengingat WA ke ibu: pra-hari-H (manual bidan & scheduler), tindak lanjut pasca-kunjungan.
import { nowIso, uuid } from "@server/infrastructure/db";
import type { Notifier } from "@server/ports/notifier";
import {
  getOutcomeByTaskId,
  getTask,
} from "@server/modules/cycles/repository/cycles";
import {
  getChild,
  listChildren,
} from "@server/modules/children/repository/children";
import {
  findPosyandu,
  listAllPosyandus,
} from "@server/modules/shared/repository/posyandus";
import { parseScanConfig } from "@server/modules/settings/domain/bidanSettings";
import {
  addDaysIso,
  isPosyanduDate,
  parseIsoDateOnly,
} from "@shared/posyanduSchedule";
import {
  findUserById,
  listKaderAssignments,
  type UserRow,
} from "@server/modules/users/repository/users";
import { audit } from "@server/modules/shared/repository/audit";
import { normalizePhone } from "@server/modules/children/domain/phone";
import { existingIdempotencyKeys } from "@server/modules/messages/repository/messages";
import { DomainError } from "@server/modules/shared/service/workflow/errors";

/**
 * Pengingat pra-hari-H ke ibu balita sasaran (H-2/H-1/hari-H).
 * Idempoten per anak+tanggal+offset — menjalankan ulang tidak menggandakan
 * pesan. Anak tanpa nomor terdaftar dilewati dan dihitung.
 */
export async function sendPreReminders(
  notifier: Notifier,
  actor: UserRow,
  input: { posyanduDate: string; offsetDays: number },
): Promise<{
  posyandu_date: string;
  offset_days: number;
  eligible: number;
  delivered: number;
  queued: number;
  duplicates: number;
  skipped_no_phone: number;
}> {
  return sendPreRemindersFor(
    notifier,
    actor.posyandu_id,
    actor.id,
    "MIDWIFE",
    input,
  );
}

interface PreReminderRecipient {
  childId: string;
  motherName: string | null;
  phone: string;
  body: string;
  idempotencyKey: string;
}

/**
 * Kriteria penerima pre-reminder yang sama persis untuk preview dan
 * dispatch (UNIDA-506): anak ACTIVE, umur <=5 tahun pada tanggal
 * posyandu (kriteria dispatch asli), nomor WA ibu valid ternormalisasi.
 */
function collectPreReminderRecipients(
  posyanduId: string,
  input: { posyanduDate: string; offsetDays: number },
): {
  eligible: number;
  skippedNoPhone: number;
  recipients: PreReminderRecipient[];
} {
  const { posyanduDate, offsetDays } = input;
  if (!parseIsoDateOnly(posyanduDate)) {
    throw new DomainError(400, "Tanggal posyandu tidak valid");
  }
  if (![0, 1, 2].includes(offsetDays)) {
    throw new DomainError(
      400,
      "Offset pengingat harus 0 (hari-H), 1 (H-1), atau 2 (H-2)",
    );
  }
  const todayIso = nowIso().slice(0, 10);
  if (posyanduDate < todayIso) {
    throw new DomainError(400, "Tanggal posyandu sudah lewat");
  }
  const posyandu = findPosyandu(posyanduId);
  if (!posyandu) throw new DomainError(404, "Posyandu tidak ditemukan");
  let templates: Record<string, unknown> = {};
  try {
    templates = JSON.parse(posyandu.message_templates ?? "{}");
  } catch {
    templates = {};
  }
  const template = String(
    templates.PRE_REMINDER_PARENT ??
      "Assalamu'alaikum Bu {mother}, saya {kader} dari Posyandu. Mengingatkan, posyandu untuk {child} pada {date}. Jangan lupa bawa Buku KIA ya, Bu. Sampai jumpa!",
  );
  const assignments = listKaderAssignments(posyanduId);
  const kaderNameForRt = (rt: string) => {
    const a = assignments.find((x: any) => x.rt_rw === rt) ?? assignments[0];
    return a
      ? (findUserById(a.kader_user_id)?.display_name ?? "Kader")
      : "Kader";
  };
  const dateLabel = new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${posyanduDate}T00:00:00Z`));

  let eligible = 0;
  let skippedNoPhone = 0;
  const recipients: PreReminderRecipient[] = [];
  const fiveYearsAgo = `${Number(posyanduDate.slice(0, 4)) - 5}${posyanduDate.slice(4)}`;
  for (const child of listChildren(posyanduId)) {
    if (child.status !== "ACTIVE") continue;
    if (
      child.date_of_birth > posyanduDate ||
      child.date_of_birth < fiveYearsAgo
    )
      continue;
    eligible++;
    const phone = normalizePhone(child.mother_phone);
    if (!phone) {
      skippedNoPhone++;
      continue;
    }
    recipients.push({
      childId: child.id,
      motherName: child.mother_name,
      phone,
      body: template
        .replaceAll("{mother}", child.mother_name ?? "")
        .replaceAll("{kader}", kaderNameForRt(child.rt_rw))
        .replaceAll("{child}", child.child_name ?? child.child_alias)
        .replaceAll("{date}", dateLabel),
      idempotencyKey: `pre-reminder:${posyanduId}:${child.id}:${posyanduDate}:${offsetDays}`,
    });
  }
  return { eligible, skippedNoPhone, recipients };
}

/**
 * Preview exact penerima pre-reminder (UNIDA-506): jumlah yang benar
 * akan dikirimi (belum pernah terkirim untuk tanggal+offset ini),
 * yang dilewati karena tanpa nomor valid, dan contoh pesannya.
 * Tidak mengirim apa pun dan tidak menulis audit kirim.
 */
export function previewPreReminders(
  actor: UserRow,
  input: { posyanduDate: string; offsetDays: number },
): {
  posyandu_date: string;
  offset_days: number;
  eligible: number;
  recipients: number;
  skipped_no_phone: number;
  already_sent: number;
  example_message: string | null;
} {
  const { eligible, skippedNoPhone, recipients } = collectPreReminderRecipients(
    actor.posyandu_id,
    input,
  );
  const already = existingIdempotencyKeys(
    recipients.map((r) => r.idempotencyKey),
  );
  const fresh = recipients.filter((r) => !already.has(r.idempotencyKey));
  return {
    posyandu_date: input.posyanduDate,
    offset_days: input.offsetDays,
    eligible,
    recipients: fresh.length,
    skipped_no_phone: skippedNoPhone,
    already_sent: recipients.length - fresh.length,
    example_message: fresh[0]?.body ?? recipients[0]?.body ?? null,
  };
}

async function sendPreRemindersFor(
  notifier: Notifier,
  posyanduId: string,
  actorId: string | null,
  actorType: "MIDWIFE" | "SYSTEM",
  input: { posyanduDate: string; offsetDays: number },
): Promise<{
  posyandu_date: string;
  offset_days: number;
  eligible: number;
  delivered: number;
  queued: number;
  duplicates: number;
  skipped_no_phone: number;
}> {
  const { posyanduDate, offsetDays } = input;
  const { eligible, skippedNoPhone, recipients } = collectPreReminderRecipients(
    posyanduId,
    input,
  );
  let delivered = 0;
  let queued = 0;
  let duplicates = 0;
  for (const recipient of recipients) {
    const res = await notifier.send({
      posyanduId,
      taskId: null,
      recipientType: "PARENT",
      recipientUserId: null,
      recipientPseudonym: recipient.motherName,
      recipientPhone: recipient.phone,
      templateCode: "PRE_REMINDER_PARENT",
      renderedBody: recipient.body,
      idempotencyKey: recipient.idempotencyKey,
    });
    if (res.duplicate) duplicates++;
    else if (res.delivered) delivered++;
    else if (res.queued) queued++;
  }
  audit({
    posyandu_id: posyanduId,
    actor_type: actorType,
    actor_id: actorId,
    entity_type: "posyandu",
    entity_id: posyanduId,
    action: "PRE_REMINDERS_SENT",
    payload: {
      posyandu_date: posyanduDate,
      offset_days: offsetDays,
      eligible,
      delivered,
      queued,
      duplicates,
      skipped_no_phone: skippedNoPhone,
    },
  });
  return {
    posyandu_date: posyanduDate,
    offset_days: offsetDays,
    eligible,
    delivered,
    queued,
    duplicates,
    skipped_no_phone: skippedNoPhone,
  };
}

/** Scheduler harian: untuk tiap posyandu beraturan, kirim offset yang jatuh hari ini. */
export async function sendDuePreReminders(notifier: Notifier): Promise<number> {
  const todayIso = nowIso().slice(0, 10);
  let sent = 0;
  for (const p of listAllPosyandus()) {
    // Scheduler tidak pernah menyentuh workspace demo (UNIDA-495):
    // pengingat demo hanya boleh dipicu manual dari sesi demo dan
    // itupun selalu simulasi lewat WorkspaceRoutedNotifier.
    if (p.kind === "demo") continue;
    const rule = parseScanConfig(p.scan_config).posyanduScheduleRule;
    if (!rule) continue;
    for (const offset of [2, 1, 0]) {
      const date = addDaysIso(todayIso, offset);
      if (!isPosyanduDate(rule, date)) continue;
      const r = await sendPreRemindersFor(notifier, p.id, null, "SYSTEM", {
        posyanduDate: date,
        offsetDays: offset,
      });
      sent += r.delivered + r.queued;
    }
  }
  return sent;
}

/**
 * Kirim draf tindak lanjut WA ke ibu setelah hasil kunjungan kader tercatat.
 * Teks disiapkan agen (template per outcome) dan di-review bidan di UI —
 * endpoint ini hanya mengirim teks final yang sudah diperiksa bidan.
 */
export async function sendFollowUp(
  notifier: Notifier,
  actor: UserRow,
  taskId: string,
  message: string,
): Promise<{ delivered: boolean; queued?: boolean }> {
  const task = getTask(taskId, actor.posyandu_id);
  if (!task) throw new DomainError(404, "Tugas tidak ditemukan");
  const outcome = getOutcomeByTaskId(task.id);
  if (!outcome)
    throw new DomainError(
      409,
      "Hasil kunjungan kader belum tercatat untuk tugas ini",
    );
  const body = message.trim();
  if (!body) throw new DomainError(400, "Pesan tindak lanjut wajib diisi");
  if (body.length > 1000)
    throw new DomainError(
      400,
      "Pesan terlalu panjang (maksimal 1000 karakter)",
    );

  const child = getChild(task.child_id, actor.posyandu_id);
  const res = await notifier.send({
    posyanduId: actor.posyandu_id,
    taskId: task.id,
    recipientType: "PARENT",
    recipientUserId: null,
    recipientPseudonym: child?.mother_name ?? null,
    recipientPhone: child?.mother_phone ?? null,
    templateCode: "FOLLOWUP_PARENT",
    renderedBody: body,
    idempotencyKey: `followup:${task.id}:${uuid()}`,
  });
  audit({
    posyandu_id: actor.posyandu_id,
    actor_type: "MIDWIFE",
    actor_id: actor.id,
    entity_type: "visit_task",
    entity_id: task.id,
    action: "FOLLOWUP_SENT",
    payload: {
      outcome_code: outcome.outcome_code,
      delivered: res.delivered,
      queued: res.queued ?? false,
    },
  });
  return { delivered: res.delivered, queued: res.queued };
}
