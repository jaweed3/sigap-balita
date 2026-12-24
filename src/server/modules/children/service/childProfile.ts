// Edit profil balita/ibu langsung oleh bidan (issue #1) — validasi sama dengan pendaftaran.
import { nowIso } from "@server/infrastructure/db";
import {
  getChild,
  listChildrenByMotherPhone,
  updateChildProfileFields,
} from "@server/modules/children/repository/children";
import { normalizePhone } from "@server/modules/children/domain/phone";
import {
  normalizeRtRw,
  parseIndonesianDate,
  sanitizeRegisterDraft,
} from "@server/modules/messages/domain/parentRegister";
import {
  normalizeBloodType,
  sanitizeOptionalHealthText,
} from "@shared/healthProfile";
import { type UserRow } from "@server/modules/users/repository/users";
import { audit } from "@server/modules/shared/repository/audit";
import { DomainError } from "@server/modules/shared/service/workflow/errors";

/**
 * Bidan mengedit profil balita/ibu LANGSUNG dari profil (issue #1) —
 * untuk kesalahan register/KIA yang diketahui bidan di tempat. Hanya
 * field yang dikirim yang diubah; validasi sama dengan createChild.
 * Route khusus BIDAN; kader tetap hanya bisa mencatat nomor WA.
 */
export function updateChildProfile(
  actor: UserRow,
  childId: string,
  input: {
    mother_name?: string;
    mother_phone?: string;
    child_name?: string;
    date_of_birth?: string;
    sex?: "L" | "P";
    rt_rw?: string;
    dasawisma?: string | null;
    health_history?: string | null;
    allergies?: string | null;
    blood_type?: string | null;
  },
): { id: string; changed_fields: string[] } {
  const child = getChild(childId, actor.posyandu_id);
  if (!child) throw new DomainError(404, "Balita tidak ditemukan");

  const fields: Parameters<typeof updateChildProfileFields>[1] = {};
  const changes: Record<string, unknown> = {};
  const note = (field: string, from: unknown, to: unknown) => {
    if (from !== to) changes[field] = { from: from ?? null, to: to ?? null };
  };

  if ("mother_name" in input) {
    const v = sanitizeRegisterDraft({
      motherName: input.mother_name,
    }).motherName;
    if (!v)
      throw new DomainError(400, "Nama ibu tidak valid — isi nama tanpa gelar");
    fields.mother_name = v;
    note("mother_name", child.mother_name, v);
  }
  if ("child_name" in input) {
    const v = sanitizeRegisterDraft({
      childName: input.child_name,
    }).childName;
    if (!v)
      throw new DomainError(
        400,
        "Nama anak tidak valid — isi nama tanpa kata 'anak'",
      );
    fields.child_name = v;
    note("child_name", child.child_name, v);
  }
  if ("mother_phone" in input) {
    const v = normalizePhone(input.mother_phone);
    if (!v)
      throw new DomainError(
        400,
        "Format nomor WA tidak valid. Contoh: 081234567890",
      );
    fields.mother_phone = v;
    if (child.mother_phone !== v) {
      changes.mother_phone = {
        phone_last4_from: child.mother_phone?.slice(-4) ?? null,
        phone_last4_to: v.slice(-4),
      };
    }
  }
  if ("date_of_birth" in input) {
    const v = parseIndonesianDate(input.date_of_birth ?? "");
    if (!v)
      throw new DomainError(
        400,
        "Tanggal lahir tidak valid. Contoh: 2025-03-12",
      );
    if (v > nowIso().slice(0, 10))
      throw new DomainError(400, "Tanggal lahir tidak boleh di masa depan");
    fields.date_of_birth = v;
    note("date_of_birth", child.date_of_birth, v);
  }
  if ("sex" in input) {
    if (input.sex !== "L" && input.sex !== "P")
      throw new DomainError(400, "Jenis kelamin wajib Laki-laki/Perempuan");
    fields.sex = input.sex;
    note("sex", child.sex, input.sex);
  }
  if ("rt_rw" in input) {
    const raw = (input.rt_rw ?? "").trim().replace(/\s+/g, " ");
    const v = normalizeRtRw(raw) ?? (raw.length >= 2 ? raw : null);
    if (!v)
      throw new DomainError(400, "RT/RW wajib diisi. Contoh: RT 01/RW 05");
    fields.rt_rw = v;
    note("rt_rw", child.rt_rw, v);
  }
  if ("dasawisma" in input) {
    const v = input.dasawisma?.trim().slice(0, 40) || null;
    fields.dasawisma = v;
    note("dasawisma", child.dasawisma, v);
  }
  if ("health_history" in input) {
    const v = sanitizeOptionalHealthText(input.health_history);
    fields.health_history = v;
    if (child.health_history !== v) changes.health_history = { changed: true };
  }
  if ("allergies" in input) {
    const v = sanitizeOptionalHealthText(input.allergies);
    fields.allergies = v;
    if (child.allergies !== v) changes.allergies = { changed: true };
  }
  if ("blood_type" in input) {
    let v: string | null = null;
    if (input.blood_type != null && String(input.blood_type).trim() !== "") {
      v = normalizeBloodType(input.blood_type);
      if (!v)
        throw new DomainError(
          400,
          "Golongan darah tidak valid — isi A, B, AB, atau O (atau kosongkan)",
        );
    }
    fields.blood_type = v;
    note("blood_type", child.blood_type, v);
  }

  // Cegah hasil edit menabrak anak lain yang sama persis (nomor+nama+tgl lahir).
  const resultPhone = fields.mother_phone ?? child.mother_phone;
  const resultName = fields.child_name ?? child.child_name;
  const resultDob = fields.date_of_birth ?? child.date_of_birth;
  if (resultPhone) {
    const clash = listChildrenByMotherPhone(resultPhone).some(
      (c) =>
        c.id !== child.id &&
        c.posyandu_id === actor.posyandu_id &&
        c.child_name.trim().toLowerCase() === resultName.trim().toLowerCase() &&
        c.date_of_birth === resultDob,
    );
    if (clash)
      throw new DomainError(
        409,
        "Anak dengan nama, nomor, dan tanggal lahir yang sama sudah terdaftar untuk nomor ini",
      );
  }

  updateChildProfileFields(child.id, fields);
  const changedFields = Object.keys(changes);
  if (changedFields.length > 0) {
    audit({
      posyandu_id: actor.posyandu_id,
      actor_type: "MIDWIFE",
      actor_id: actor.id,
      entity_type: "child",
      entity_id: child.id,
      action: "CHILD_PROFILE_UPDATED",
      payload: { changes },
    });
  }
  return { id: child.id, changed_fields: changedFields };
}
