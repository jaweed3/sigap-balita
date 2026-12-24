import type { RegisterDraft } from "@server/modules/messages/domain/parentRegister/types";

/**
 * Cukup untuk memulai klarifikasi: nama ibu DAN (nama anak atau tanggal
 * lahir/umur). Syarat dua field mencegah teks bebas biasa ke bidan
 * terpotong menjadi alur data register.
 */
export function hasEnoughRegisterData(draft: RegisterDraft): boolean {
  return Boolean(
    draft.motherName && (draft.childName || draft.dateOfBirth || draft.ageText),
  );
}

export type NewRegisterField =
  "motherName" | "childName" | "dateOfBirth" | "sex" | "rtRw";

/**
 * Field yang masih kurang untuk membuat record anak BARU dari WA.
 * Lebih ketat dari hasEnoughRegisterData: record baru wajib punya nama ibu,
 * nama anak, tanggal lahir nyata (umur saja tidak cukup akurat untuk register),
 * jenis kelamin, dan RT/RW — persis kolom NOT NULL di tabel children.
 */
export function missingNewRegisterFields(
  draft: RegisterDraft,
): NewRegisterField[] {
  const missing: NewRegisterField[] = [];
  if (!draft.motherName) missing.push("motherName");
  if (!draft.childName) missing.push("childName");
  if (!draft.dateOfBirth) missing.push("dateOfBirth");
  if (!draft.sex) missing.push("sex");
  if (!draft.rtRw) missing.push("rtRw");
  return missing;
}

export function isCompleteNewRegisterDraft(draft: RegisterDraft): boolean {
  return missingNewRegisterFields(draft).length === 0;
}

/**
 * Payload `draft_json` sesi WA per tahap state machine register.
 * Satu tempat bentuknya — pemanggil tidak merakit JSON tahap per cabang.
 * Invariant: tahap "invited" hanya penanda sesi aktif (bukan draf);
 * "confirm" menunggu ya/tidak; "submitted" hanya pendaftaran baru
 * terkonfirmasi yang menunggu bidan membuka form.
 */
export type RegisterDraftStage = "invited" | "confirm" | "submitted";

export interface RegisterDraftPayload extends RegisterDraft {
  stage: RegisterDraftStage;
  invitedAt: string;
  newRegistration?: boolean;
  submittedAt?: string;
  via?: "voice" | "text";
}

export function inviteDraftPayload(
  now: string,
  opts: { newRegistration?: boolean; motherName?: string } = {},
): RegisterDraftPayload {
  return {
    stage: "invited",
    invitedAt: now,
    ...(opts.newRegistration ? { newRegistration: true } : {}),
    ...(opts.motherName ? { motherName: opts.motherName } : {}),
  };
}

export function confirmDraftPayload(
  draft: RegisterDraft,
  now: string,
  opts: { newRegistration?: boolean } = {},
): RegisterDraftPayload {
  return {
    ...draft,
    stage: "confirm",
    invitedAt: now,
    ...(opts.newRegistration ? { newRegistration: true } : {}),
  };
}

export function submittedNewRegistrationPayload(
  draft: RegisterDraft,
  now: string,
  via: "voice" | "text",
): RegisterDraftPayload {
  return {
    ...draft,
    stage: "submitted",
    invitedAt: now,
    newRegistration: true,
    submittedAt: now,
    via,
  };
}

/** Ya/Tidak tegas untuk jawaban klarifikasi bot (teks pendek saja). */
export function confirmationAnswer(text: string): "yes" | "no" | null {
  const t = text
    .trim()
    .toLowerCase()
    .replace(/[.!]+$/, "")
    .replace(/\s*,\s*/g, " ");
  if (
    /^(ya|iya|yeah|yes|ok|oke|betul|benar|setuju|iya benar|ya benar|betul bu|benar bu|1)$/.test(
      t,
    )
  )
    return "yes";
  if (
    /^(salah|bukan|tidak|nggak|enggak|tidak benar|salah bu|bukan bu|2)$/.test(t)
  )
    return "no";
  return null;
}
