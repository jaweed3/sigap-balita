// Pendataan register lewat WA: undangan ke nomor terdaftar/baru, draf WA, keputusan atas perubahan.
import { nowIso, uuid } from "@server/infrastructure/db";
import {
  getChild,
  listChildrenByMotherPhone,
  setChildPendingRegister,
  updateChildRegisterFields,
} from "@server/modules/children/repository/children";
import { normalizePhone } from "@server/modules/children/domain/phone";
import { buildRegisterInviteText } from "@server/modules/messages/domain/parentBot";
import {
  inviteDraftPayload,
  sanitizeRegisterDraft,
} from "@server/modules/messages/domain/parentRegister";
import {
  getConversation,
  setConversationDraft,
} from "@server/modules/messages/repository/whatsapp";
import { findPosyandu } from "@server/modules/shared/repository/posyandus";
import { type UserRow } from "@server/modules/users/repository/users";
import { audit } from "@server/modules/shared/repository/audit";
import type { Notifier } from "@server/ports/notifier";
import { DomainError } from "@server/modules/shared/service/workflow/errors";

/** Kirim undangan melengkapi data register via WA ke ibu (setelah nomornya dicatat bidan/kader). */
export async function sendRegisterInvite(
  notifier: Notifier,
  actor: UserRow,
  childId: string,
): Promise<{ delivered: boolean; queued?: boolean }> {
  const child = getChild(childId, actor.posyandu_id);
  if (!child) throw new DomainError(404, "Balita tidak ditemukan");
  if (!child.mother_phone)
    throw new DomainError(
      409,
      "Nomor WA ibu belum diisi — catat nomornya dulu, baru kirim undangan.",
    );
  const posyandu = findPosyandu(actor.posyandu_id);
  const invite = buildRegisterInviteText({
    motherName: child.mother_name,
    posyanduName: posyandu?.name ?? null,
  });
  const res = await notifier.send({
    posyanduId: actor.posyandu_id,
    taskId: null,
    recipientType: "PARENT",
    recipientUserId: null,
    recipientPseudonym: child.mother_name,
    recipientPhone: child.mother_phone,
    templateCode: invite.templateCode,
    renderedBody: invite.text,
    idempotencyKey: `register-invite:${child.id}:${uuid()}`,
  });
  // Tandai sesi percakapan ini aktif untuk pendataan — voice note ibu
  // hanya diproses selama penanda ini ada (lihat gerbang di ParentReplyService).
  setConversationDraft(
    child.mother_phone,
    actor.posyandu_id,
    JSON.stringify(inviteDraftPayload(nowIso())),
    nowIso(),
  );
  audit({
    posyandu_id: actor.posyandu_id,
    actor_type: "MIDWIFE",
    actor_id: actor.id,
    entity_type: "child",
    entity_id: child.id,
    action: "REGISTER_INVITE_SENT",
    payload: { delivered: res.delivered, queued: res.queued ?? false },
  });
  return { delivered: res.delivered, queued: res.queued };
}

/**
 * Kirim undangan pendataan WA ke nomor yang BELUM terdaftar (form Tambah
 * Data mode WhatsApp): sesi undangan ditandai newRegistration — hanya sesi
 * inilah yang membuat balasan teks/voice note dari nomor asing diproses bot.
 */
export async function sendRegisterInviteToNewPhone(
  notifier: Notifier,
  actor: UserRow,
  input: { phone: string; mother_name?: string },
): Promise<{ delivered: boolean; queued?: boolean; phone: string }> {
  const phone = normalizePhone(input.phone);
  if (!phone)
    throw new DomainError(
      400,
      "Format nomor WA tidak valid. Contoh: 081234567890",
    );
  const existing = listChildrenByMotherPhone(phone).filter(
    (c) => c.posyandu_id === actor.posyandu_id,
  );
  if (existing.length > 0) {
    throw new DomainError(
      409,
      "Nomor ini sudah terdaftar untuk ibu/balita yang ada — gunakan tombol Kirim undangan dari detail anaknya",
    );
  }
  const motherName = input.mother_name
    ? (sanitizeRegisterDraft({ motherName: input.mother_name }).motherName ??
      null)
    : null;
  const posyandu = findPosyandu(actor.posyandu_id);
  const invite = buildRegisterInviteText({
    motherName,
    posyanduName: posyandu?.name ?? null,
  });
  const res = await notifier.send({
    posyanduId: actor.posyandu_id,
    taskId: null,
    recipientType: "PARENT",
    recipientUserId: null,
    recipientPseudonym: motherName,
    recipientPhone: phone,
    templateCode: invite.templateCode,
    renderedBody: invite.text,
    idempotencyKey: `register-invite-new:${uuid()}`,
  });
  const now = nowIso();
  setConversationDraft(
    phone,
    actor.posyandu_id,
    JSON.stringify(
      inviteDraftPayload(now, {
        newRegistration: true,
        motherName: motherName ?? undefined,
      }),
    ),
    now,
  );
  audit({
    posyandu_id: actor.posyandu_id,
    actor_type: "MIDWIFE",
    actor_id: actor.id,
    entity_type: "child",
    entity_id: null,
    action: "REGISTER_INVITE_SENT",
    payload: {
      delivered: res.delivered,
      queued: res.queued ?? false,
      new_registration: true,
      phone_last4: phone.slice(-4),
    },
  });
  return { delivered: res.delivered, queued: res.queued, phone };
}

/**
 * Ambil status/draf pendaftaran baru dari WA untuk auto-fill form Tambah
 * Data. Draf hanya dikembalikan setelah ibu mengonfirmasi "ya" ke bot
 * (stage submitted) — status sebelumnya cukup memberi tahu UI tahapnya.
 */
export function getNewRegisterDraft(
  actor: UserRow,
  rawPhone: string,
): {
  status: string;
  draft: {
    motherName: string | null;
    childName: string | null;
    dateOfBirth: string | null;
    sex: "L" | "P" | null;
    rtRw: string | null;
    ageText: string | null;
  } | null;
  submittedAt: string | null;
  via: string | null;
} {
  const phone = normalizePhone(rawPhone);
  if (!phone)
    throw new DomainError(
      400,
      "Format nomor WA tidak valid. Contoh: 081234567890",
    );
  const none = {
    status: "none",
    draft: null,
    submittedAt: null,
    via: null,
  } as const;
  const conv = getConversation(phone);
  if (!conv || conv.posyandu_id !== actor.posyandu_id || !conv.draft_json)
    return { ...none };
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(conv.draft_json) as Record<string, unknown>;
  } catch {
    return { ...none };
  }
  if (raw.newRegistration !== true) return { ...none };
  const stage = typeof raw.stage === "string" ? raw.stage : "invited";
  if (stage !== "submitted")
    return { status: stage, draft: null, submittedAt: null, via: null };
  const clean = sanitizeRegisterDraft(raw as never);
  return {
    status: "submitted",
    draft: {
      motherName: clean.motherName ?? null,
      childName: clean.childName ?? null,
      dateOfBirth: clean.dateOfBirth ?? null,
      sex: clean.sex ?? null,
      rtRw: clean.rtRw ?? null,
      ageText: clean.ageText ?? null,
    },
    submittedAt: typeof raw.submittedAt === "string" ? raw.submittedAt : null,
    via: typeof raw.via === "string" ? raw.via : null,
  };
}

/**
 * Keputusan bidan atas perubahan register dari WA: APPROVE menerapkan field
 * yang tertunda ke record anak; REJECT membuangnya. Data lama tidak berubah
 * selama masih pending — persis pola tugas kunjungan & rujukan.
 */
export function decideRegisterUpdate(
  actor: UserRow,
  childId: string,
  decision: "APPROVE" | "REJECT",
): { decision: string } {
  const child = getChild(childId, actor.posyandu_id);
  if (!child) throw new DomainError(404, "Balita tidak ditemukan");
  if (!child.pending_register_json)
    throw new DomainError(
      409,
      "Tidak ada perubahan data WA yang menunggu keputusan",
    );
  let fields: Record<string, string> = {};
  try {
    const parsed = JSON.parse(child.pending_register_json) as {
      fields?: Record<string, unknown>;
    };
    for (const [k, v] of Object.entries(parsed.fields ?? {})) {
      if (typeof v === "string" && v.trim()) fields[k] = v;
    }
  } catch {
    throw new DomainError(
      409,
      "Data perubahan tertunda tidak terbaca — tolak perubahan ini lalu minta ibu kirim ulang.",
    );
  }
  if (decision === "APPROVE") {
    updateChildRegisterFields(child.id, {
      mother_name: fields.mother_name,
      child_name: fields.child_name,
      date_of_birth: fields.date_of_birth,
      sex: fields.sex,
      rt_rw: fields.rt_rw,
    });
  }
  setChildPendingRegister(child.id, null, null);
  audit({
    posyandu_id: actor.posyandu_id,
    actor_type: "MIDWIFE",
    actor_id: actor.id,
    entity_type: "child",
    entity_id: child.id,
    action:
      decision === "APPROVE"
        ? "REGISTER_UPDATE_APPROVED"
        : "REGISTER_UPDATE_REJECTED",
    payload: { fields: Object.keys(fields) },
  });
  return { decision };
}
