// Pencatatan balita/ibu oleh bidan: nomor WA ibu dan pendaftaran anak baru.
import { nowIso, uuid } from "@server/infrastructure/db";
import {
  getChild,
  insertChild,
  insertImmunization,
  listChildren,
  listChildrenByMotherPhone,
  updateChildMotherPhone,
} from "@server/modules/children/repository/children";
import { normalizePhone } from "@server/modules/children/domain/phone";
import {
  normalizeRtRw,
  parseIndonesianDate,
  sanitizeRegisterDraft,
} from "@server/modules/messages/domain/parentRegister";
import {
  setConversationDraft,
  upsertConversation,
} from "@server/modules/messages/repository/whatsapp";
import { findPosyandu } from "@server/modules/shared/repository/posyandus";
import { resolveAntigenCatalog } from "@shared/vaccineCatalog";
import {
  normalizeBloodType,
  sanitizeOptionalHealthText,
} from "@shared/healthProfile";
import {
  listKaderAssignmentsByKader,
  type UserRow,
} from "@server/modules/users/repository/users";
import { hasActiveTaskForKaderChild } from "@server/modules/cycles/repository/cycles";
import { audit } from "@server/modules/shared/repository/audit";
import { DomainError } from "@server/modules/shared/service/workflow/errors";

/**
 * Bidan/kader mencatat nomor WA ibu dari register/kartu — nomor kanonik
 * 62… disimpan agar balasan WA masuk (Baileys/bridge) bisa dicocokkan.
 * Audit hanya menyimpan 4 digit terakhir nomor.
 */
export function updateMotherPhone(
  actor: UserRow,
  childId: string,
  rawPhone: string,
): { phone: string } {
  const child = getChild(childId, actor.posyandu_id);
  if (!child) throw new DomainError(404, "Balita tidak ditemukan");
  // UNIDA-498: kader hanya boleh mengubah nomor ibu balita di RT
  // penugasannya atau yang sedang jadi tugas aktif miliknya. Kader RT
  // lain tidak boleh mengalihkan nomor ibu (IDOR antar-RT).
  if (actor.role === "KADER") {
    const childRt = normalizeRtRw(child.rt_rw) ?? child.rt_rw.trim();
    const inAssignedRt = listKaderAssignmentsByKader(
      actor.id,
      actor.posyandu_id,
    ).some(
      (a: { rt_rw: string }) =>
        (normalizeRtRw(a.rt_rw) ?? a.rt_rw.trim()) === childRt,
    );
    if (
      !inAssignedRt &&
      !hasActiveTaskForKaderChild(actor.id, actor.posyandu_id, child.id)
    ) {
      throw new DomainError(
        403,
        "Balita ini di luar wilayah tugas Anda. Minta bidan mengubah nomor WA ibunya.",
      );
    }
  }
  const phone = normalizePhone(rawPhone);
  if (!phone)
    throw new DomainError(
      400,
      "Format nomor WA tidak valid. Contoh: 081234567890",
    );
  updateChildMotherPhone(child.id, phone);
  audit({
    posyandu_id: actor.posyandu_id,
    actor_type: actor.role === "KADER" ? "KADER" : "MIDWIFE",
    actor_id: actor.id,
    entity_type: "child",
    entity_id: child.id,
    action: "MOTHER_PHONE_UPDATED",
    payload: { phone_last4: phone.slice(-4) },
  });
  return { phone };
}

/**
 * Daftarkan ibu & balita BARU oleh bidan — dari form manual, atau dari kolom
 * yang terisi otomatis dari WA (source="whatsapp") setelah ibu terkonfirmasi.
 * record anak dibuat bidan di sini, bot WA tidak pernah membuat record sendiri.
 */
export function createChild(
  actor: UserRow,
  input: {
    mother_name: string;
    mother_phone: string;
    child_name: string;
    date_of_birth: string;
    sex: "L" | "P";
    rt_rw: string;
    source?: "manual" | "whatsapp";
    health_history?: string | null;
    allergies?: string | null;
    blood_type?: string | null;
  },
): { id: string; child_alias: string } {
  const motherName = sanitizeRegisterDraft({
    motherName: input.mother_name,
  }).motherName;
  const childName = sanitizeRegisterDraft({
    childName: input.child_name,
  }).childName;
  if (!motherName)
    throw new DomainError(
      400,
      "Nama ibu tidak valid — isi nama tanpa gelar, contoh: Sari Wulandari",
    );
  if (!childName)
    throw new DomainError(
      400,
      "Nama anak tidak valid — isi nama tanpa kata 'anak', contoh: Aisyah Putri",
    );
  const phone = normalizePhone(input.mother_phone);
  if (!phone)
    throw new DomainError(
      400,
      "Format nomor WA tidak valid. Contoh: 081234567890",
    );
  const dob = parseIndonesianDate(input.date_of_birth ?? "");
  if (!dob)
    throw new DomainError(400, "Tanggal lahir tidak valid. Contoh: 2025-03-12");
  const today = nowIso().slice(0, 10);
  if (dob > today)
    throw new DomainError(400, "Tanggal lahir tidak boleh di masa depan");
  if (input.sex !== "L" && input.sex !== "P")
    throw new DomainError(
      400,
      "Jenis kelamin anak wajib dipilih (Laki-laki/Perempuan)",
    );
  const rtRaw = (input.rt_rw ?? "").trim().replace(/\s+/g, " ");
  const rtRw = normalizeRtRw(rtRaw) ?? (rtRaw.length >= 2 ? rtRaw : null);
  if (!rtRw)
    throw new DomainError(400, "RT/RW wajib diisi. Contoh: RT 01/RW 05");
  // Field kesehatan opsional (issue #4): hanya bila memang tercatat.
  const healthHistory = sanitizeOptionalHealthText(input.health_history);
  const allergies = sanitizeOptionalHealthText(input.allergies);
  let bloodType: string | null = null;
  if (input.blood_type != null && String(input.blood_type).trim() !== "") {
    bloodType = normalizeBloodType(input.blood_type);
    if (!bloodType)
      throw new DomainError(
        400,
        "Golongan darah tidak valid — isi A, B, AB, atau O (atau kosongkan bila belum diketahui)",
      );
  }

  // Duplikat persis untuk nomor yang sama (nama + tanggal lahir sama) ditolak;
  // nomor yang sama untuk anak lain (kakak/adik) tetap boleh.
  const duplicate = listChildrenByMotherPhone(phone).some(
    (c) =>
      c.posyandu_id === actor.posyandu_id &&
      c.child_name.trim().toLowerCase() === childName.toLowerCase() &&
      c.date_of_birth === dob,
  );
  if (duplicate)
    throw new DomainError(
      409,
      `Anak "${childName}" dengan nomor ini sudah terdaftar — periksa kembali, atau ubah datanya dari detail yang ada`,
    );

  const aliases = new Set(
    listChildren(actor.posyandu_id).map((c) => c.child_alias),
  );
  let seq = aliases.size + 1;
  let alias = `BAL-${String(seq).padStart(3, "0")}`;
  while (aliases.has(alias)) {
    seq++;
    alias = `BAL-${String(seq).padStart(3, "0")}`;
  }

  const id = uuid();
  const now = nowIso();
  insertChild({
    id,
    posyandu_id: actor.posyandu_id,
    child_alias: alias,
    child_name: childName,
    date_of_birth: dob,
    sex: input.sex,
    mother_name: motherName,
    mother_phone: phone,
    health_history: healthHistory,
    allergies,
    blood_type: bloodType,
    pending_register_json: null,
    pending_register_at: null,
    rt_rw: rtRw,
    dasawisma: null,
    has_kia_book: 0,
    birth_weight_kg: null,
    status: "ACTIVE",
    profile_source: "MANUAL",
    created_at: now,
    updated_at: now,
  });
  // Anak baru langsung punya daftar imunisasi awal dari katalog posyandu
  // (issue #2): semua antigen berstatus DUE sampai bidan mencatat pemberian.
  const catalog = resolveAntigenCatalog(
    findPosyandu(actor.posyandu_id)?.scan_config,
  );
  for (const antigen of catalog) {
    insertImmunization({
      id: uuid(),
      posyandu_id: actor.posyandu_id,
      child_id: id,
      import_run_id: null,
      antigen,
      dose_status: "DUE",
      date_given: null,
      due_date: null,
      place: null,
      created_at: now,
    });
  }
  const source = input.source ?? "manual";
  if (source === "whatsapp") {
    // Draf WA yang dipakai untuk auto-fill sudah berbuah record — bersihkan
    // sesi pendataan nomor ini agar tidak terpakai dua kali, lalu tautkan
    // percakapan ke anak yang baru dibuat.
    setConversationDraft(phone, actor.posyandu_id, null, now);
    upsertConversation(phone, actor.posyandu_id, id, now);
  }
  audit({
    posyandu_id: actor.posyandu_id,
    actor_type: "MIDWIFE",
    actor_id: actor.id,
    entity_type: "child",
    entity_id: id,
    action: "CHILD_CREATED",
    payload: {
      via: source,
      phone_last4: phone.slice(-4),
      child_alias: alias,
    },
  });
  return { id, child_alias: alias };
}
