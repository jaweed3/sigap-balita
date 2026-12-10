import { nowIso, uuid } from "../infrastructure/db";
import type { Notifier } from "../interfaces/notifier";
import { SimulatedWhatsAppNotifier } from "../interfaces/adapters/simulatedWhatsApp";
import {
  closeCompletedTasks, findLatestTaskByMotherPhone, getCycle, getOutcomeByMutation, getReferral, getTask,
  insertOutcome, insertReferral, latestCycle, listApprovedTasks, updateCycleStatus, updateReferralStatus, updateTaskStatus,
} from "../repositories/cycles";
import { findChildByMotherPhone, getChild, getImmunization, updateImmunizationStatus } from "../repositories/children";
import { recordMessageReply } from "../repositories/messages";
import { classifyParentReply, type ParentReplyIntent } from "../domain/parentReply";
import { normalizePhone } from "../domain/phone";
import { findPosyandu } from "../repositories/posyandus";
import { findUserById, type UserRow } from "../repositories/users";
import { audit } from "../repositories/audit";
import { transitionReferral, type ReferralAction } from "../domain/referral";
import type { OutcomeCode } from "../../shared/types";

export class DomainError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export class WorkflowService {
  constructor(private readonly notifier: Notifier = new SimulatedWhatsAppNotifier()) {}

  approveTask(actor: UserRow, taskId: string): void {
    const task = getTask(taskId, actor.posyandu_id);
    if (!task) throw new DomainError(404, "Tugas tidak ditemukan");
    updateTaskStatus(task.id, "APPROVED", { approved_by: actor.id, approved_at: nowIso(), postponement_reason: null });
    audit({ posyandu_id: actor.posyandu_id, actor_type: "MIDWIFE", actor_id: actor.id, entity_type: "visit_task", entity_id: task.id, action: "TASK_APPROVED" });
  }

  postponeTask(actor: UserRow, taskId: string, reason: string): void {
    if (!reason.trim()) throw new DomainError(400, "Alasan penundaan wajib diisi");
    const task = getTask(taskId, actor.posyandu_id);
    if (!task) throw new DomainError(404, "Tugas tidak ditemukan");
    updateTaskStatus(task.id, "DRAFT", { postponement_reason: reason.trim() });
    audit({ posyandu_id: actor.posyandu_id, actor_type: "MIDWIFE", actor_id: actor.id, entity_type: "visit_task", entity_id: task.id, action: "TASK_POSTPONED", decision_reason: reason.trim() });
  }

  async dispatchCycle(actor: UserRow, cycleId: string): Promise<{ dispatched: number; messages: number }> {
    const cycle = getCycle(cycleId, actor.posyandu_id);
    if (!cycle) throw new DomainError(404, "Siklus tidak ditemukan");
    const tasks = listApprovedTasks(cycleId);
    const templates = JSON.parse(findPosyandu(actor.posyandu_id)?.message_templates ?? "{}");
    const now = nowIso();
    let messages = 0;

    for (const t of tasks) {
      updateTaskStatus(t.id, "ASSIGNED", { assigned_at: now });
      const kader = findUserById(t.assigned_kader_id);
      const kaderName = kader?.display_name ?? "Kader";
      const parentBody = String(templates.REMINDER_PARENT ?? "Assalamu'alaikum Bu {mother}, saya {kader} dari Posyandu. Anak Ibu belum tercatat ditimbang bulan ini. Balas 1 untuk kunjungan, 2 untuk posyandu.")
        .replace("{mother}", t.mother_name ?? "").replace("{kader}", kaderName);

      const a = await this.notifier.send({
        posyanduId: actor.posyandu_id, taskId: t.id, recipientType: "KADER",
        recipientUserId: t.assigned_kader_id, recipientPseudonym: null,
        templateCode: "TASK_ASSIGNED", renderedBody: `Tugas kunjungan ${t.child_name ?? "balita"} (${t.rt_rw}). Buka daftar tugas untuk detailnya.`,
        idempotencyKey: `dispatch:${cycle.id}:${t.id}:kader`,
      });
      const b = await this.notifier.send({
        posyanduId: actor.posyandu_id, taskId: t.id, recipientType: "PARENT",
        recipientUserId: null, recipientPseudonym: t.mother_name,
        recipientPhone: t.mother_phone ?? null,
        templateCode: "REMINDER_PARENT", renderedBody: parentBody,
        idempotencyKey: `dispatch:${cycle.id}:${t.id}:parent`,
      });
      messages += (a.delivered ? 1 : 0) + (b.delivered ? 1 : 0);
    }

    updateCycleStatus(cycle.id, "DISPATCHED", { dispatched_at: now });
    audit({ posyandu_id: actor.posyandu_id, actor_type: "MIDWIFE", actor_id: actor.id, entity_type: "scan_cycle", entity_id: cycle.id, action: "CYCLE_DISPATCHED", payload: { tasks: tasks.length } });
    return { dispatched: tasks.length, messages };
  }

  startTask(actor: UserRow, taskId: string): void {
    const task = getTask(taskId, actor.posyandu_id);
    if (!task) throw new DomainError(404, "Tugas tidak ditemukan");
    if (task.assigned_kader_id !== actor.id) throw new DomainError(403, "Tugas bukan milik Anda");
    updateTaskStatus(task.id, "IN_PROGRESS", { started_at: task.started_at ?? nowIso() });
  }

  recordOutcome(actor: UserRow, taskId: string, outcomeCode: OutcomeCode, notes: string | undefined, clientMutationId: string): { status: string; duplicate?: boolean } {
    const task = getTask(taskId, actor.posyandu_id);
    if (!task) throw new DomainError(404, "Tugas tidak ditemukan");
    if (task.assigned_kader_id !== actor.id) throw new DomainError(403, "Tugas bukan milik Anda");
    if (getOutcomeByMutation(clientMutationId)) return { status: task.status, duplicate: true };

    const now = nowIso();
    insertOutcome({
      id: uuid(), task_id: task.id, posyandu_id: actor.posyandu_id, reported_by: actor.id,
      outcome_code: outcomeCode, notes: notes ?? null, client_mutation_id: clientMutationId,
      reported_at: now, created_at: now,
    });

    const status = outcomeCode === "DANGER_SIGN" ? "ESCALATED"
      : ["HOUSE_EMPTY", "CHILD_SICK", "REFUSED"].includes(outcomeCode) ? "RESCHEDULED" : "COMPLETED";
    updateTaskStatus(task.id, status, { completed_at: now });

    if (status === "ESCALATED") {
      insertReferral({
        id: uuid(), posyandu_id: actor.posyandu_id, cycle_id: task.cycle_id, child_id: task.child_id,
        source_task_id: task.id, reason: notes?.trim() || "Tanda bahaya dilaporkan kader saat kunjungan",
        status: "PENDING_MIDWIFE_APPROVAL", created_at: now, updated_at: now,
      });
    }

    audit({ posyandu_id: actor.posyandu_id, actor_type: "KADER", actor_id: actor.id, entity_type: "visit_task", entity_id: task.id, action: "OUTCOME_RECORDED", payload: { outcome_code: outcomeCode, status } });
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
  /**
   * Jembatan balasan ibu via WhatsApp (Baileys onInbound / endpoint demo).
   * Ibu tidak membuka web: balasan "1"/"2"/teks bebas dicatat di pesan
   * pengingat tugasnya, tampil di dashboard bidan (Evaluasi & WA), dan:
   *  - tanda bahaya → tugas ESCALATED + kandidat rujukan baru untuk bidan (jalur cepat)
   *  - minta jadwal ulang → tugas RESCHEDULED (terpantau bidan)
   *  - "1"/"2"/lainnya → tercatat saja; kader tetap berkunjung seperti biasa
   * Agen tidak membalas dengan nasihat klinis apa pun di jalur ini.
   */
  handleParentReply(input: {
    posyanduId?: string | null;
    taskId?: string | null;
    fromPhone?: string | null;
    body: string;
  }): { handled: boolean; intent?: ParentReplyIntent; replyCode?: string; taskId?: string } {
    const phone = normalizePhone(input.fromPhone);
    let task: any = null;
    if (input.taskId && input.posyanduId) {
      task = getTask(input.taskId, input.posyanduId);
    } else if (phone) {
      const child = findChildByMotherPhone(phone);
      if (child) task = findLatestTaskByMotherPhone(phone, child.posyandu_id);
    }
    if (!task) return { handled: false };

    const now = nowIso();
    const { intent, replyCode } = classifyParentReply(input.body);
    recordMessageReply(task.id, replyCode, now);

    if (intent === "RESCHEDULE") {
      updateTaskStatus(task.id, "RESCHEDULED", { completed_at: now });
    } else if (intent === "DANGER_SIGN") {
      updateTaskStatus(task.id, "ESCALATED", { completed_at: now });
      insertReferral({
        id: uuid(), posyandu_id: task.posyandu_id, cycle_id: task.cycle_id, child_id: task.child_id,
        source_task_id: task.id, reason: `Tanda bahaya dilaporkan ibu via WhatsApp: ${input.body.trim().slice(0, 160)}`,
        status: "PENDING_MIDWIFE_APPROVAL", created_at: now, updated_at: now,
      });
    }

    audit({
      posyandu_id: task.posyandu_id, actor_type: "SYSTEM", actor_id: null,
      entity_type: "visit_task", entity_id: task.id, action: "PARENT_REPLY_RECORDED",
      payload: { intent, reply_code: replyCode, via: input.taskId ? "endpoint" : "baileys" },
      decision_reason: intent === "DANGER_SIGN" || intent === "RESCHEDULE" ? input.body.trim().slice(0, 160) : null,
    });
    return { handled: true, intent, replyCode, taskId: task.id };
  }

  /** Pintasan untuk callback masuk Baileys (resolusi task dari nomor pengirim). */
  handleParentReplyByPhone(fromPhone: string, body: string) {
    return this.handleParentReply({ fromPhone, body });
  }

  /** Validasi transisi ada di domain/referral.ts; service hanya mengeksekusi + audit. */
  private transitionReferral(actor: UserRow, referralId: string, action: ReferralAction) {
    const referral = getReferral(referralId, actor.posyandu_id);
    if (!referral) throw new DomainError(404, "Rujukan tidak ditemukan");
    const result = transitionReferral(referral.status, action);
    if (!result.ok) throw new DomainError(409, result.message);
    return { referral, to: result.to };
  }

  decideReferral(actor: UserRow, referralId: string, decision: "APPROVE" | "REJECT"): void {
    const { to } = this.transitionReferral(actor, referralId, decision);
    updateReferralStatus(referralId, actor.posyandu_id, to, { decided_by: actor.id, decided_at: nowIso() });
    audit({ posyandu_id: actor.posyandu_id, actor_type: "MIDWIFE", actor_id: actor.id, entity_type: "referral", entity_id: referralId, action: decision === "APPROVE" ? "REFERRAL_APPROVED" : "REFERRAL_REJECTED" });
  }

  sendReferral(actor: UserRow, referralId: string): void {
    const { to } = this.transitionReferral(actor, referralId, "SEND");
    updateReferralStatus(referralId, actor.posyandu_id, to, { sent_at: nowIso() });
    audit({ posyandu_id: actor.posyandu_id, actor_type: "MIDWIFE", actor_id: actor.id, entity_type: "referral", entity_id: referralId, action: "REFERRAL_SENT_TO_PUSKESMAS" });
  }

  resolveReferral(actor: UserRow, referralId: string, notes?: string): void {
    const { to } = this.transitionReferral(actor, referralId, "RESOLVE");
    updateReferralStatus(referralId, actor.posyandu_id, to, { resolution_notes: notes?.trim() ? notes.trim() : "Sudah ditangani di Puskesmas" });
    audit({ posyandu_id: actor.posyandu_id, actor_type: "MIDWIFE", actor_id: actor.id, entity_type: "referral", entity_id: referralId, action: "REFERRAL_RESOLVED", payload: { notes: notes ?? null } });
  }

  /** Bidan membuat kandidat rujukan manual dari detail ibu & balita (langkah 1). */
  createReferral(actor: UserRow, childId: string, reason: string): { id: string } {
    if (!reason.trim()) throw new DomainError(400, "Alasan rujukan wajib diisi");
    const child = getChild(childId, actor.posyandu_id);
    if (!child) throw new DomainError(404, "Balita tidak ditemukan");
    const now = nowIso();
    const id = uuid();
    insertReferral({
      id, posyandu_id: actor.posyandu_id, cycle_id: latestCycle(actor.posyandu_id)?.id ?? null,
      child_id: child.id, source_task_id: null, reason: reason.trim(),
      status: "PENDING_MIDWIFE_APPROVAL", created_at: now, updated_at: now,
    });
    audit({ posyandu_id: actor.posyandu_id, actor_type: "MIDWIFE", actor_id: actor.id, entity_type: "referral", entity_id: id, action: "REFERRAL_CREATED", payload: { child_id: child.id, reason: reason.trim() } });
    return { id };
  }

  /**
   * Bidan mengubah status imunisasi satu antigen (custom vaksin):
   * GIVEN (sudah, tanggal diisi bila belum ada) / DUE (belum — terjadwal) / MISSED (terlewat).
   */
  updateImmunization(actor: UserRow, childId: string, immunizationId: string, doseStatus: "GIVEN" | "DUE" | "MISSED", dateGiven?: string): void {
    const imm = getImmunization(immunizationId, actor.posyandu_id);
    if (!imm || imm.child_id !== childId) throw new DomainError(404, "Catatan imunisasi tidak ditemukan");
    const effectiveDate = doseStatus === "GIVEN" ? (dateGiven?.trim() || imm.date_given || nowIso().slice(0, 10)) : null;
    updateImmunizationStatus(immunizationId, doseStatus, effectiveDate);
    audit({ posyandu_id: actor.posyandu_id, actor_type: "MIDWIFE", actor_id: actor.id, entity_type: "immunization", entity_id: immunizationId, action: "IMMUNIZATION_STATUS_UPDATED", payload: { child_id: childId, antigen: imm.antigen, dose_status: doseStatus, date_given: effectiveDate } });
  }

  closeCycle(actor: UserRow, cycleId: string): void {
    const now = nowIso();
    const cycle = getCycle(cycleId, actor.posyandu_id);
    if (!cycle) throw new DomainError(404, "Siklus tidak ditemukan");
    closeCompletedTasks(cycle.id, actor.id, now);
    updateCycleStatus(cycle.id, "CLOSED", { closed_by: actor.id, closed_at: now });
    audit({ posyandu_id: actor.posyandu_id, actor_type: "MIDWIFE", actor_id: actor.id, entity_type: "scan_cycle", entity_id: cycle.id, action: "CYCLE_CLOSED" });
  }
}
