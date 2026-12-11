import { nowIso, uuid } from "../infrastructure/db";
import type { Notifier } from "../ports/notifier";
import {
  closeCompletedTasks,
  getCycle,
  getOutcomeByMutation,
  getOutcomeByTaskId,
  getReferral,
  getTask,
  insertOutcome,
  insertReferral,
  latestCycle,
  listApprovedTasks,
  updateCycleStatus,
  updateReferralStatus,
  updateTaskStatus,
} from "../repositories/cycles";
import {
  getChild,
  getImmunization,
  insertChild,
  insertImmunization,
  listChildren,
  listImmunizationsByChild,
  listChildrenByMotherPhone,
  setChildPendingRegister,
  updateChildMotherPhone,
  updateChildProfileFields,
  updateChildRegisterFields,
  updateImmunizationStatus,
} from "../repositories/children";
import { normalizePhone } from "../domain/phone";
import { buildRegisterInviteText } from "../domain/parentBot";
import {
  inviteDraftPayload,
  normalizeRtRw,
  parseIndonesianDate,
  sanitizeRegisterDraft,
} from "../domain/parentRegister";
import {
  getConversation,
  setConversationDraft,
  upsertConversation,
} from "../repositories/whatsapp";
import {
  findPosyandu,
  mergePosyanduScanConfig,
} from "../repositories/posyandus";
import {
  matchCatalogAntigen,
  normalizeAntigenList,
  resolveAntigenCatalog,
} from "../../shared/vaccineCatalog";
import {
  normalizeBloodType,
  sanitizeOptionalHealthText,
} from "../../shared/healthProfile";
import { findUserById, type UserRow } from "../repositories/users";
import { ParentReplyService } from "./parentReplyService";
import { audit } from "../repositories/audit";
import { transitionReferral, type ReferralAction } from "../domain/referral";
import type { OutcomeCode } from "../../shared/types";
import {
  canStartKaderTask,
  outcomeRequiresNotes,
} from "../../shared/kaderSummary";
import { draftFollowUpMessage } from "../../shared/followUp";

export class DomainError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export class WorkflowService {
  constructor(
    private readonly notifier: Notifier,
    private readonly parentReplies: ParentReplyService,
  ) {}

  approveTask(actor: UserRow, taskId: string): void {
    const task = getTask(taskId, actor.posyandu_id);
    if (!task) throw new DomainError(404, "Tugas tidak ditemukan");
    updateTaskStatus(task.id, "APPROVED", {
      approved_by: actor.id,
      approved_at: nowIso(),
      postponement_reason: null,
    });
    audit({
      posyandu_id: actor.posyandu_id,
      actor_type: "MIDWIFE",
      actor_id: actor.id,
      entity_type: "visit_task",
      entity_id: task.id,
      action: "TASK_APPROVED",
    });
  }

  postponeTask(actor: UserRow, taskId: string, reason: string): void {
    if (!reason.trim())
      throw new DomainError(400, "Alasan penundaan wajib diisi");
    const task = getTask(taskId, actor.posyandu_id);
    if (!task) throw new DomainError(404, "Tugas tidak ditemukan");
    updateTaskStatus(task.id, "DRAFT", { postponement_reason: reason.trim() });
    audit({
      posyandu_id: actor.posyandu_id,
      actor_type: "MIDWIFE",
      actor_id: actor.id,
      entity_type: "visit_task",
      entity_id: task.id,
      action: "TASK_POSTPONED",
      decision_reason: reason.trim(),
    });
  }

  async dispatchCycle(
    actor: UserRow,
    cycleId: string,
  ): Promise<{
    dispatched: number;
    delivered: number;
    queued: number;
    messages: number;
  }> {
    const cycle = getCycle(cycleId, actor.posyandu_id);
    if (!cycle) throw new DomainError(404, "Siklus tidak ditemukan");
    const tasks = listApprovedTasks(cycleId);
    const templates = JSON.parse(
      findPosyandu(actor.posyandu_id)?.message_templates ?? "{}",
    );
    const now = nowIso();
    let delivered = 0;
    let queued = 0;

    for (const t of tasks) {
      updateTaskStatus(t.id, "ASSIGNED", { assigned_at: now });
      const kader = findUserById(t.assigned_kader_id);
      const kaderName = kader?.display_name ?? "Kader";
      const parentBody = String(
        templates.REMINDER_PARENT ??
          "Assalamu'alaikum Bu {mother}, saya {kader} dari Posyandu. Anak Ibu belum tercatat ditimbang bulan ini. Balas 1 untuk kunjungan, 2 untuk posyandu.",
      )
        .replaceAll("{mother}", t.mother_name ?? "")
        .replaceAll("{kader}", kaderName);

      const a = await this.notifier.send({
        posyanduId: actor.posyandu_id,
        taskId: t.id,
        recipientType: "KADER",
        recipientUserId: t.assigned_kader_id,
        recipientPseudonym: null,
        templateCode: "TASK_ASSIGNED",
        renderedBody: `Tugas kunjungan ${t.child_name ?? "balita"} (${t.rt_rw}). Buka daftar tugas untuk detailnya.`,
        idempotencyKey: `dispatch:${cycle.id}:${t.id}:kader`,
      });
      const b = await this.notifier.send({
        posyanduId: actor.posyandu_id,
        taskId: t.id,
        recipientType: "PARENT",
        recipientUserId: null,
        recipientPseudonym: t.mother_name,
        recipientPhone: t.mother_phone ?? null,
        templateCode: "REMINDER_PARENT",
        renderedBody: parentBody,
        idempotencyKey: `dispatch:${cycle.id}:${t.id}:parent`,
      });
      delivered += (a.delivered ? 1 : 0) + (b.delivered ? 1 : 0);
      queued += (a.queued ? 1 : 0) + (b.queued ? 1 : 0);
    }

    updateCycleStatus(cycle.id, "DISPATCHED", { dispatched_at: now });
    audit({
      posyandu_id: actor.posyandu_id,
      actor_type: "MIDWIFE",
      actor_id: actor.id,
      entity_type: "scan_cycle",
      entity_id: cycle.id,
      action: "CYCLE_DISPATCHED",
      payload: { tasks: tasks.length, delivered, queued },
    });
    // `messages` dipertahankan sebagai alias delivered untuk kompatibilitas pemanggil lama.
    return { dispatched: tasks.length, delivered, queued, messages: delivered };
  }

  /**
   * Kirim draf tindak lanjut WA ke ibu setelah hasil kunjungan kader tercatat.
   * Teks disiapkan agen (template per outcome) dan di-review bidan di UI —
   * endpoint ini hanya mengirim teks final yang sudah diperiksa bidan.
   */
  async sendFollowUp(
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
    const res = await this.notifier.send({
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

  /**
   * Bidan/kader mencatat nomor WA ibu dari register/kartu — nomor kanonik
   * 62… disimpan agar balasan WA masuk (Baileys/bridge) bisa dicocokkan.
   * Audit hanya menyimpan 4 digit terakhir nomor.
   */
  updateMotherPhone(
    actor: UserRow,
    childId: string,
    rawPhone: string,
  ): { phone: string } {
    const child = getChild(childId, actor.posyandu_id);
    if (!child) throw new DomainError(404, "Balita tidak ditemukan");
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

  /** Kirim undangan melengkapi data register via WA ke ibu (setelah nomornya dicatat bidan/kader). */
  async sendRegisterInvite(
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
    const res = await this.notifier.send({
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
   * Daftarkan ibu & balita BARU oleh bidan — dari form manual, atau dari kolom
   * yang terisi otomatis dari WA (source="whatsapp") setelah ibu terkonfirmasi.
   * record anak dibuat bidan di sini, bot WA tidak pernah membuat record sendiri.
   */
  createChild(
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
      throw new DomainError(
        400,
        "Tanggal lahir tidak valid. Contoh: 2025-03-12",
      );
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

  /**
   * Bidan mengedit profil balita/ibu LANGSUNG dari profil (issue #1) —
   * untuk kesalahan register/KIA yang diketahui bidan di tempat. Hanya
   * field yang dikirim yang diubah; validasi sama dengan createChild.
   * Route khusus BIDAN; kader tetap hanya bisa mencatat nomor WA.
   */
  updateChildProfile(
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
        throw new DomainError(
          400,
          "Nama ibu tidak valid — isi nama tanpa gelar",
        );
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
      if (child.health_history !== v)
        changes.health_history = { changed: true };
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
          c.child_name.trim().toLowerCase() ===
            resultName.trim().toLowerCase() &&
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

  /** Katalog antigen efektif posyandu (issue #2) + penanda kustom vs bawaan. */
  getAntigenCatalog(actor: UserRow): {
    antigens: string[];
    is_custom: boolean;
  } {
    const raw = findPosyandu(actor.posyandu_id)?.scan_config;
    const antigens = resolveAntigenCatalog(raw);
    let isCustom = false;
    try {
      const cfg = JSON.parse(raw ?? "{}") as { antigens?: unknown };
      isCustom = normalizeAntigenList(cfg.antigens) !== null;
    } catch {
      isCustom = false;
    }
    return { antigens, is_custom: isCustom };
  }

  /** Bidan mengatur daftar jenis vaksin yang dilayani posyandunya (issue #2). */
  updateAntigenCatalog(
    actor: UserRow,
    rawAntigens: unknown,
  ): { antigens: string[] } {
    const antigens = normalizeAntigenList(rawAntigens);
    if (!antigens) {
      throw new DomainError(
        400,
        "Daftar vaksin tidak valid — isi 1–40 jenis, masing-masing 2–40 karakter (huruf/angka/spasi/-/+/.), tanpa duplikat",
      );
    }
    mergePosyanduScanConfig(actor.posyandu_id, { antigens });
    audit({
      posyandu_id: actor.posyandu_id,
      actor_type: "MIDWIFE",
      actor_id: actor.id,
      entity_type: "posyandu",
      entity_id: actor.posyandu_id,
      action: "ANTIGEN_CATALOG_UPDATED",
      payload: { count: antigens.length },
    });
    return { antigens };
  }

  /**
   * Bidan mencatat pemberian vaksin baru (issue #2) — antigen harus dari
   * katalog posyandu. GIVEN wajib tanggal (default hari ini); duplikat
   * antigen yang sudah GIVEN ditolak.
   */
  addImmunization(
    actor: UserRow,
    childId: string,
    input: {
      antigen: string;
      dose_status: "GIVEN" | "DUE" | "MISSED";
      date_given?: string | null;
      due_date?: string | null;
      place?: string | null;
    },
  ): { id: string } {
    const child = getChild(childId, actor.posyandu_id);
    if (!child) throw new DomainError(404, "Balita tidak ditemukan");
    const catalog = resolveAntigenCatalog(
      findPosyandu(actor.posyandu_id)?.scan_config,
    );
    const antigen = matchCatalogAntigen(catalog, input.antigen);
    if (!antigen) {
      throw new DomainError(
        400,
        `Jenis vaksin "${input.antigen}" tidak ada di daftar posyandu — tambahkan dulu di pengaturan jenis vaksin`,
      );
    }
    if (
      input.dose_status !== "GIVEN" &&
      input.dose_status !== "DUE" &&
      input.dose_status !== "MISSED"
    ) {
      throw new DomainError(400, "Status vaksin tidak valid");
    }
    const parseOptDate = (
      raw: string | null | undefined,
      label: string,
    ): string | null => {
      if (raw == null || String(raw).trim() === "") return null;
      const v = parseIndonesianDate(String(raw));
      if (!v)
        throw new DomainError(400, `${label} tidak valid. Contoh: 2025-03-12`);
      return v;
    };
    let dateGiven: string | null = null;
    const dueDate = parseOptDate(input.due_date, "Tanggal jatuh tempo");
    if (input.dose_status === "GIVEN") {
      dateGiven =
        parseOptDate(input.date_given, "Tanggal diberikan") ??
        nowIso().slice(0, 10);
      if (dateGiven > nowIso().slice(0, 10))
        throw new DomainError(
          400,
          "Tanggal diberikan tidak boleh di masa depan",
        );
    }
    const place = input.place?.trim().slice(0, 60) || null;

    const existing = listImmunizationsByChild(childId);
    const sameAntigen = existing.filter(
      (i) => i.antigen.toLowerCase() === antigen.toLowerCase(),
    );
    const givenRow = sameAntigen.find((i) => i.dose_status === "GIVEN");
    const scheduledRow = sameAntigen.find(
      (i) => i.dose_status === "DUE" || i.dose_status === "MISSED",
    );
    if (input.dose_status === "GIVEN" && givenRow) {
      throw new DomainError(
        409,
        `${antigen} untuk ${child.child_name} sudah tercatat diberikan`,
      );
    }
    if (!givenRow && scheduledRow) {
      // Antigen ini sudah terjadwal (bawaan katalog/import): pencatatan baru
      // mengonversi baris terjadwal itu, bukan membuat baris ganda.
      if (
        scheduledRow.dose_status === input.dose_status &&
        (dueDate ? scheduledRow.due_date === dueDate : !scheduledRow.due_date)
      ) {
        throw new DomainError(
          409,
          `${antigen} dengan status & jadwal yang sama sudah tercatat`,
        );
      }
      updateImmunizationStatus(
        scheduledRow.id,
        input.dose_status,
        dateGiven,
        place,
        dueDate,
      );
      audit({
        posyandu_id: actor.posyandu_id,
        actor_type: "MIDWIFE",
        actor_id: actor.id,
        entity_type: "immunization",
        entity_id: scheduledRow.id,
        action: "IMMUNIZATION_CREATED",
        payload: {
          child_id: childId,
          antigen,
          dose_status: input.dose_status,
          date_given: dateGiven,
          due_date: dueDate,
          place,
          converted_from: scheduledRow.dose_status,
        },
      });
      return { id: scheduledRow.id };
    }
    if (givenRow) {
      throw new DomainError(
        409,
        `${antigen} untuk ${child.child_name} sudah tercatat diberikan`,
      );
    }
    if (
      sameAntigen.some(
        (i) =>
          i.dose_status === input.dose_status &&
          (dueDate ? i.due_date === dueDate : !dueDate),
      )
    ) {
      throw new DomainError(
        409,
        `${antigen} dengan status & jadwal yang sama sudah tercatat`,
      );
    }

    const id = uuid();
    insertImmunization({
      id,
      posyandu_id: actor.posyandu_id,
      child_id: childId,
      import_run_id: null,
      antigen,
      dose_status: input.dose_status,
      date_given: dateGiven,
      due_date: dueDate,
      place,
      created_at: nowIso(),
    });
    audit({
      posyandu_id: actor.posyandu_id,
      actor_type: "MIDWIFE",
      actor_id: actor.id,
      entity_type: "immunization",
      entity_id: id,
      action: "IMMUNIZATION_CREATED",
      payload: {
        child_id: childId,
        antigen,
        dose_status: input.dose_status,
        date_given: dateGiven,
        due_date: dueDate,
        place,
      },
    });
    return { id };
  }

  /**
   * Kirim undangan pendataan WA ke nomor yang BELUM terdaftar (form Tambah
   * Data mode WhatsApp): sesi undangan ditandai newRegistration — hanya sesi
   * inilah yang membuat balasan teks/voice note dari nomor asing diproses bot.
   */
  async sendRegisterInviteToNewPhone(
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
    const res = await this.notifier.send({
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
  getNewRegisterDraft(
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
  decideRegisterUpdate(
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

  startTask(actor: UserRow, taskId: string): void {
    const task = getTask(taskId, actor.posyandu_id);
    if (!task) throw new DomainError(404, "Tugas tidak ditemukan");
    if (task.assigned_kader_id !== actor.id)
      throw new DomainError(403, "Tugas bukan milik Anda");
    if (!canStartKaderTask(task.status)) {
      throw new DomainError(
        409,
        `Tugas berstatus ${task.status} tidak bisa dimulai — kunjungan hanya dari status Belum Dikunjungi atau Jadwal Ulang`,
      );
    }
    updateTaskStatus(task.id, "IN_PROGRESS", {
      started_at: task.started_at ?? nowIso(),
    });
  }

  /**
   * Kader mengirim pesan WA template ke ibu untuk tugasnya sendiri.
   * Teks SELALU dihasilkan server (template posyandu / draf tindak lanjut per
   * outcome) — client tidak bisa mengirim teks bebas, dan pesan hanya untuk
   * tugas yang sudah di-dispatch bidan (status ASSIGNED ke atas). Tindak
   * lanjut teks-baru tetap lewat review bidan (sendFollowUp).
   */
  async sendKaderParentMessage(
    actor: UserRow,
    taskId: string,
    kind: "reminder" | "followup",
  ): Promise<{
    delivered: boolean;
    queued?: boolean;
    duplicate?: boolean;
    templateCode: string;
  }> {
    const task = getTask(taskId, actor.posyandu_id);
    if (!task) throw new DomainError(404, "Tugas tidak ditemukan");
    if (task.assigned_kader_id !== actor.id)
      throw new DomainError(403, "Tugas bukan milik Anda");
    const child = getChild(task.child_id, actor.posyandu_id);
    if (!child) throw new DomainError(404, "Balita tidak ditemukan");
    const posyandu = findPosyandu(actor.posyandu_id);

    let body: string;
    let templateCode: string;
    let idempotencyKey: string;

    if (kind === "reminder") {
      if (!["ASSIGNED", "IN_PROGRESS", "RESCHEDULED"].includes(task.status)) {
        throw new DomainError(
          409,
          "Pengingat hanya bisa dikirim untuk tugas yang belum/sedang dikunjungi",
        );
      }
      const templates = JSON.parse(posyandu?.message_templates ?? "{}");
      body = String(
        templates.REMINDER_PARENT ??
          "Assalamu'alaikum Bu {mother}, saya {kader} dari Posyandu. Anak Ibu belum tercatat ditimbang bulan ini. Balas 1 untuk kunjungan, 2 untuk posyandu.",
      )
        .replaceAll("{mother}", child.mother_name ?? "")
        .replaceAll("{kader}", actor.display_name);
      templateCode = "REMINDER_PARENT";
      idempotencyKey = `kader-reminder:${task.id}:${nowIso().slice(0, 10)}`;
    } else {
      const outcome = getOutcomeByTaskId(task.id);
      if (!outcome)
        throw new DomainError(
          409,
          "Hasil kunjungan belum tercatat — tindak lanjut tersedia setelah hasil dicatat",
        );
      if (task.status === "CLOSED")
        throw new DomainError(409, "Tugas siklus ini sudah ditutup bidan");
      let flags: unknown = [];
      try {
        flags = JSON.parse(task.reason_flags ?? "[]");
      } catch {
        flags = [];
      }
      body = draftFollowUpMessage({
        outcomeCode: outcome.outcome_code as OutcomeCode,
        motherName: child.mother_name,
        childName: child.child_name,
        posyanduName: posyandu?.name ?? null,
        reasonFlags: flags as never,
      });
      templateCode = "FOLLOWUP_PARENT";
      idempotencyKey = `kader-followup:${task.id}:${outcome.id}`;
    }

    const res = await this.notifier.send({
      posyanduId: actor.posyandu_id,
      taskId: task.id,
      recipientType: "PARENT",
      recipientUserId: null,
      recipientPseudonym: child.mother_name,
      recipientPhone: child.mother_phone ?? null,
      templateCode,
      renderedBody: body,
      idempotencyKey,
    });
    audit({
      posyandu_id: actor.posyandu_id,
      actor_type: "KADER",
      actor_id: actor.id,
      entity_type: "visit_task",
      entity_id: task.id,
      action: "KADER_PARENT_MESSAGE_SENT",
      payload: {
        kind,
        template_code: templateCode,
        delivered: res.delivered,
        queued: res.queued ?? false,
        duplicate: res.duplicate ?? false,
      },
    });
    return {
      delivered: res.delivered,
      queued: res.queued,
      duplicate: res.duplicate,
      templateCode,
    };
  }

  recordOutcome(
    actor: UserRow,
    taskId: string,
    outcomeCode: OutcomeCode,
    notes: string | undefined,
    clientMutationId: string,
  ): { status: string; duplicate?: boolean } {
    const task = getTask(taskId, actor.posyandu_id);
    if (!task) throw new DomainError(404, "Tugas tidak ditemukan");
    if (task.assigned_kader_id !== actor.id)
      throw new DomainError(403, "Tugas bukan milik Anda");
    if (getOutcomeByMutation(clientMutationId))
      return { status: task.status, duplicate: true };
    if (!["ASSIGNED", "IN_PROGRESS", "RESCHEDULED"].includes(task.status)) {
      throw new DomainError(
        409,
        `Hasil tidak bisa dicatat untuk tugas berstatus ${task.status}`,
      );
    }
    if (outcomeRequiresNotes(outcomeCode) && !notes?.trim()) {
      throw new DomainError(
        400,
        `Catatan wajib diisi untuk hasil "${outcomeCode}" agar bidan bisa menindaklanjuti`,
      );
    }

    const now = nowIso();
    insertOutcome({
      id: uuid(),
      task_id: task.id,
      posyandu_id: actor.posyandu_id,
      reported_by: actor.id,
      outcome_code: outcomeCode,
      notes: notes ?? null,
      client_mutation_id: clientMutationId,
      reported_at: now,
      created_at: now,
    });

    const status =
      outcomeCode === "DANGER_SIGN"
        ? "ESCALATED"
        : ["HOUSE_EMPTY", "CHILD_SICK", "REFUSED"].includes(outcomeCode)
          ? "RESCHEDULED"
          : "COMPLETED";
    updateTaskStatus(task.id, status, { completed_at: now });

    if (status === "ESCALATED") {
      insertReferral({
        id: uuid(),
        posyandu_id: actor.posyandu_id,
        cycle_id: task.cycle_id,
        child_id: task.child_id,
        source_task_id: task.id,
        reason: notes?.trim() || "Tanda bahaya dilaporkan kader saat kunjungan",
        status: "PENDING_MIDWIFE_APPROVAL",
        created_at: now,
        updated_at: now,
      });
    }

    audit({
      posyandu_id: actor.posyandu_id,
      actor_type: "KADER",
      actor_id: actor.id,
      entity_type: "visit_task",
      entity_id: task.id,
      action: "OUTCOME_RECORDED",
      payload: { outcome_code: outcomeCode, status },
    });
    return { status };
  }

  /**
   * Alur rujukan (4 langkah, tujuan akhirnya selalu Puskesmas binaan):
   *  1. Kandidat terdeteksi (pindaian BGM / laporan tanda bahaya kader / dibuat bidan)
   *     → status PENDING_MIDWIFE_APPROVAL
   *  2. Keputusan bidan: APPROVE → APPROVED (siap dikirim) | REJECT → REJECTED (terminal)
   *  3. Kirim ke Puskesmas: APPROVED → SENT (sent_at tercatat, ibu diarahkan ke Puskesmas)
   *  4. Selesai ditangani: SENT → RESOLVED (catatan hasil dari Puskesmas)
   * Transisi di luar urutan ditolak 409 agar tidak ada rujukan "melayang" tanpa jejak.
   */
  async handleParentReply(input: Parameters<ParentReplyService["handle"]>[0]) {
    return this.parentReplies.handle(input);
  }

  /** Pintasan untuk callback masuk Baileys (resolusi balita dari nomor pengirim). */
  async handleParentReplyByPhone(
    fromPhone: string,
    body: string,
    messageId?: string | null,
    audio?: { bytes: Uint8Array; mimeType?: string } | null,
  ) {
    return this.parentReplies.handleByPhone(
      fromPhone,
      body,
      messageId,
      audio ?? null,
    );
  }

  /** Validasi transisi ada di domain/referral.ts; service hanya mengeksekusi + audit. */
  private transitionReferral(
    actor: UserRow,
    referralId: string,
    action: ReferralAction,
  ) {
    const referral = getReferral(referralId, actor.posyandu_id);
    if (!referral) throw new DomainError(404, "Rujukan tidak ditemukan");
    const result = transitionReferral(referral.status, action);
    if (!result.ok) throw new DomainError(409, result.message);
    return { referral, to: result.to };
  }

  decideReferral(
    actor: UserRow,
    referralId: string,
    decision: "APPROVE" | "REJECT",
  ): void {
    const { to } = this.transitionReferral(actor, referralId, decision);
    updateReferralStatus(referralId, actor.posyandu_id, to, {
      decided_by: actor.id,
      decided_at: nowIso(),
    });
    audit({
      posyandu_id: actor.posyandu_id,
      actor_type: "MIDWIFE",
      actor_id: actor.id,
      entity_type: "referral",
      entity_id: referralId,
      action:
        decision === "APPROVE" ? "REFERRAL_APPROVED" : "REFERRAL_REJECTED",
    });
  }

  sendReferral(actor: UserRow, referralId: string): void {
    const { to } = this.transitionReferral(actor, referralId, "SEND");
    updateReferralStatus(referralId, actor.posyandu_id, to, {
      sent_at: nowIso(),
    });
    audit({
      posyandu_id: actor.posyandu_id,
      actor_type: "MIDWIFE",
      actor_id: actor.id,
      entity_type: "referral",
      entity_id: referralId,
      action: "REFERRAL_SENT_TO_PUSKESMAS",
    });
  }

  resolveReferral(actor: UserRow, referralId: string, notes?: string): void {
    const { to } = this.transitionReferral(actor, referralId, "RESOLVE");
    updateReferralStatus(referralId, actor.posyandu_id, to, {
      resolution_notes: notes?.trim()
        ? notes.trim()
        : "Sudah ditangani di Puskesmas",
    });
    audit({
      posyandu_id: actor.posyandu_id,
      actor_type: "MIDWIFE",
      actor_id: actor.id,
      entity_type: "referral",
      entity_id: referralId,
      action: "REFERRAL_RESOLVED",
      payload: { notes: notes ?? null },
    });
  }

  /** Bidan membuat kandidat rujukan manual dari detail ibu & balita (langkah 1). */
  createReferral(
    actor: UserRow,
    childId: string,
    reason: string,
  ): { id: string } {
    if (!reason.trim())
      throw new DomainError(400, "Alasan rujukan wajib diisi");
    const child = getChild(childId, actor.posyandu_id);
    if (!child) throw new DomainError(404, "Balita tidak ditemukan");
    const now = nowIso();
    const id = uuid();
    insertReferral({
      id,
      posyandu_id: actor.posyandu_id,
      cycle_id: latestCycle(actor.posyandu_id)?.id ?? null,
      child_id: child.id,
      source_task_id: null,
      reason: reason.trim(),
      status: "PENDING_MIDWIFE_APPROVAL",
      created_at: now,
      updated_at: now,
    });
    audit({
      posyandu_id: actor.posyandu_id,
      actor_type: "MIDWIFE",
      actor_id: actor.id,
      entity_type: "referral",
      entity_id: id,
      action: "REFERRAL_CREATED",
      payload: { child_id: child.id, reason: reason.trim() },
    });
    return { id };
  }

  /**
   * Bidan mengubah status imunisasi satu antigen (custom vaksin):
   * GIVEN (sudah, tanggal diisi bila belum ada) / DUE (belum — terjadwal) / MISSED (terlewat).
   */
  updateImmunization(
    actor: UserRow,
    childId: string,
    immunizationId: string,
    doseStatus: "GIVEN" | "DUE" | "MISSED",
    dateGiven?: string,
    place?: string | null,
  ): void {
    const imm = getImmunization(immunizationId, actor.posyandu_id);
    if (!imm || imm.child_id !== childId)
      throw new DomainError(404, "Catatan imunisasi tidak ditemukan");
    const parsedDate = dateGiven?.trim()
      ? parseIndonesianDate(dateGiven.trim())
      : null;
    if (dateGiven?.trim() && !parsedDate)
      throw new DomainError(
        400,
        "Tanggal diberikan tidak valid. Contoh: 2025-03-12",
      );
    const effectiveDate =
      doseStatus === "GIVEN"
        ? parsedDate || imm.date_given || nowIso().slice(0, 10)
        : null;
    const cleanPlace = place?.trim().slice(0, 60) || null;
    updateImmunizationStatus(
      immunizationId,
      doseStatus,
      effectiveDate,
      cleanPlace,
    );
    audit({
      posyandu_id: actor.posyandu_id,
      actor_type: "MIDWIFE",
      actor_id: actor.id,
      entity_type: "immunization",
      entity_id: immunizationId,
      action: "IMMUNIZATION_STATUS_UPDATED",
      payload: {
        child_id: childId,
        antigen: imm.antigen,
        dose_status: doseStatus,
        date_given: effectiveDate,
      },
    });
  }

  closeCycle(actor: UserRow, cycleId: string): void {
    const now = nowIso();
    const cycle = getCycle(cycleId, actor.posyandu_id);
    if (!cycle) throw new DomainError(404, "Siklus tidak ditemukan");
    closeCompletedTasks(cycle.id, actor.id, now);
    updateCycleStatus(cycle.id, "CLOSED", {
      closed_by: actor.id,
      closed_at: now,
    });
    audit({
      posyandu_id: actor.posyandu_id,
      actor_type: "MIDWIFE",
      actor_id: actor.id,
      entity_type: "scan_cycle",
      entity_id: cycle.id,
      action: "CYCLE_CLOSED",
    });
  }
}
