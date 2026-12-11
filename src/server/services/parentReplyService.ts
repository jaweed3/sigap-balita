import { nowIso, uuid } from "../infrastructure/db";
import type { Notifier } from "../interfaces/notifier";
import {
  findLatestTaskByChild, findLatestTaskByMotherPhone, getTask, insertReferral, latestCycle, updateTaskStatus,
} from "../repositories/cycles";
import { getChild, listChildrenByMotherPhone, listImmunizationsByChild, listMeasurementsByChild, setChildPendingRegister } from "../repositories/children";
import { hasSentTemplateTo, recordMessageReply } from "../repositories/messages";
import { getConversation, markForwardGreeted, setConversationDraft, tryInsertInbound, upsertConversation } from "../repositories/whatsapp";
import { classifyParentReply, type ParentReplyIntent } from "../domain/parentReply";
import {
  buildMotherReply, buildNotRegisteredReply, buildRegisterConfirmText, buildRegisterIncompleteText, buildRegisterMismatchText,
  buildRegisterRetryText, buildRegisterThanksText, buildSelectChildReply, buildVoiceFallbackText,
} from "../domain/parentBot";
import { createRegisterExtractorFromEnv, type RegisterExtractor } from "../interfaces/adapters/llmParse";
import { createTranscriberFromEnv, type Transcriber } from "../interfaces/adapters/stt";
import { confirmationAnswer, hasEnoughRegisterData, missingNewRegisterFields, sanitizeRegisterDraft, type NewRegisterField, type RegisterDraft } from "../domain/parentRegister";
import { normalizePhone } from "../domain/phone";
import { findPosyandu } from "../repositories/posyandus";
import { findUserById, findUserByRole } from "../repositories/users";
import { audit } from "../repositories/audit";

/**
 * Otak bot WhatsApp ibu: satu pintu untuk semua balasan masuk
 * (Baileys onInbound / endpoint demo) — lihat docblock `handle`.
 * Dipisah dari WorkflowService agar alur web (approve/dispatch/
 * rujukan) dan alur percakapan ibu bisa berubah sendiri-sendiri;
 * keduanya berbagi repository & domain yang sama.
 */
export class ParentReplyService {
  constructor(
    private readonly notifier: Notifier,
    private readonly transcriber: Transcriber | null = createTranscriberFromEnv(),
    private readonly registerExtractor: RegisterExtractor = createRegisterExtractorFromEnv(),
  ) {}

  private static maskPhone(phone: string | null): string {
    return phone ? `•••${phone.slice(-4)}` : "tanpa-nomor";
  }

  private static readonly NEW_REGISTER_LABELS: Record<NewRegisterField, string> = {
    motherName: "nama ibu",
    childName: "nama anak",
    dateOfBirth: "tanggal lahir anak",
    sex: "jenis kelamin anak",
    rtRw: "RT/RW",
  };

/**
   * Jembatan balasan ibu via WhatsApp (Baileys onInbound / endpoint demo)
   * sekaligus otak botnya. Ibu tidak membuka web; identitasnya nomor HP.
   *
   * Urutan penanganan:
   *  1. Klasifikasi deterministik (tanda bahaya selalu paling dulu —
   *     sebelum pertanyaan terjadwal maupun pemilihan balita).
   *  2. Dedupe berdasarkan messageId transport (redelivery Baileys).
   *  3. Resolusi balita dari nomor; ibu dengan >1 balita memilih via
   *     nomor urut (memori percakapan di wa_conversations).
   *  4. Efek domain lama: tercatat di pesan pengingat, tanda bahaya →
   *     ESCALATED + kandidat rujukan, jadwal ulang → RESCHEDULED.
   *  5. Bot MEMBALAS ke ibu (template dari domain/parentBot): konfirmasi,
   *     tanya imunisasi/berat/jadwal dari data DB, arahan darurat, atau
   *     teruskan ke bidan/kader untuk teks bebas. Bot tidak memberi
   *     nasihat klinis apa pun.
   */
  async handle(input: {
    posyanduId?: string | null;
    taskId?: string | null;
    fromPhone?: string | null;
    body: string;
    messageId?: string | null;
    audio?: { bytes: Uint8Array; mimeType?: string } | null;
  }): Promise<{ handled: boolean; intent?: ParentReplyIntent | "SELECT_CHILD" | "REGISTER_DATA" | "REGISTER_CONFIRMED" | "VOICE_FALLBACK" | "VOICE_IGNORED"; replyCode?: string; taskId?: string; duplicate?: boolean; replied?: boolean }> {
    const phone = normalizePhone(input.fromPhone);
    const now = nowIso();
    // Gerbang voice note: HANYA diproses bila bidan sedang meminta data register
    // ke nomor ini (undangan aktif / draf menunggu klarifikasi). Di luar itu
    // voice note tidak digubris: tidak ditranskrip, tidak dibalas — hanya terlog.
    const convEarly = phone ? getConversation(phone) : null;
    type ConvDraft = RegisterDraft & { stage?: string; invitedAt?: string; newRegistration?: boolean; submittedAt?: string; via?: string };
    let earlyDraft: ConvDraft | null = null;
    if (convEarly?.draft_json) {
      try { earlyDraft = JSON.parse(convEarly.draft_json) as ConvDraft; } catch { earlyDraft = null; }
    }
    const invitedRecently = Boolean(
      earlyDraft?.invitedAt && Date.now() - Date.parse(earlyDraft.invitedAt) < 7 * 24 * 3600 * 1000,
    );
    const registerActive = Boolean(earlyDraft && (earlyDraft.stage !== "invited" || invitedRecently));
    if (input.audio && !registerActive) {
      console.info(`[wa-voice] voice note dari ${ParentReplyService.maskPhone(phone)} diabaikan — tidak ada undangan pendataan aktif`);
      return { handled: true, intent: "VOICE_IGNORED", replyCode: "VOICE_IGNORED", replied: false };
    }
    // Voice note: transkrip STT menjadi teks yang sama dengan ketikan.
    // Bila STT tidak tersedia/gagal, bodyText tetap kosong dan ditangani
    // blok fallback di bawah — tidak pernah mengarang isi pesan.
    let bodyText = input.body ?? "";
    if (!bodyText.trim() && input.audio?.bytes?.length && this.transcriber) {
      bodyText = (await this.transcriber.transcribe(input.audio.bytes, input.audio.mimeType).catch(() => null)) ?? "";
      console.info(
        bodyText
          ? `[wa-voice] transkrip voice note dari ${ParentReplyService.maskPhone(phone)} diterima (${bodyText.length} karakter)`
          : `[wa-voice] voice note dari ${ParentReplyService.maskPhone(phone)} tidak tertranskrip (STT absen/gagal/kosong)`,
      );
    } else if (!bodyText.trim() && input.audio) {
      console.info(`[wa-voice] voice note dari ${ParentReplyService.maskPhone(phone)} diterima tanpa audio yang bisa ditranskripsikan`);
    }
    const { intent, replyCode } = classifyParentReply(bodyText);

    let task: any = null;
    let candidates: any[] = [];
    if (input.taskId && input.posyanduId) {
      task = getTask(input.taskId, input.posyanduId);
      const byTask = task ? getChild(task.child_id, input.posyanduId) : null;
      if (byTask) candidates = [byTask];
    }
    if (candidates.length === 0 && phone) {
      candidates = listChildrenByMotherPhone(phone);
      if (input.posyanduId) candidates = candidates.filter((c) => c.posyandu_id === input.posyanduId);
    }
    // Nomor belum terdaftar tapi bidan sedang mengundangnya untuk pendaftaran
    // baru: posyandu diambil dari sesi undangan (wa_conversations), bukan tebakan.
    const posyanduId: string | null = candidates[0]?.posyandu_id ?? convEarly?.posyandu_id ?? input.posyanduId ?? null;
    const newRegDraft = earlyDraft?.newRegistration ? earlyDraft : null;
    const newRegActive = Boolean(newRegDraft && (newRegDraft.stage === "confirm" || invitedRecently));
    const newRegSubmitted = Boolean(newRegDraft && newRegDraft.stage === "submitted");

    if (input.messageId && phone && posyanduId) {
      const inserted = tryInsertInbound({
        messageId: input.messageId, posyanduId, phone, body: bodyText,
        taskId: task?.id ?? null, intent, createdAt: now,
      });
      if (!inserted) return { handled: true, duplicate: true, intent, replyCode, taskId: task?.id };
    }

    const sendReply = async (templateCode: string, text: string, recipientPseudonym: string | null) => {
      if (!phone || !posyanduId) return false;
      const idempotencyKey = input.messageId
        ? `wa-reply:${input.messageId}`
        : intent === "DANGER_SIGN"
          ? uuid()
          : `wa-reply:${phone}:${templateCode}:${now.slice(0, 10)}`;
      const res = await this.notifier.send({
        posyanduId, taskId: task?.id ?? null, recipientType: "PARENT",
        recipientUserId: null, recipientPseudonym, recipientPhone: phone,
        templateCode, renderedBody: text, idempotencyKey,
      });
      return res.delivered;
    };

    if (candidates.length === 0 && !newRegActive) {
      if (newRegSubmitted) {
        // Data pendaftaran baru sudah terkonfirmasi ibu dan menunggu bidan di
        // form Tambah Data — pesan susulan dari nomor yang sama tidak perlu
        // dibalas dan tidak boleh membuka ulang klarifikasi.
        console.info(`[wa-register] pesan susulan dari ${ParentReplyService.maskPhone(phone)} diabaikan — pendaftaran baru sudah terkirim ke bidan`);
        return { handled: true, intent, replyCode, replied: false };
      }
      let replied = false;
      if (phone && posyanduId) {
        const msg = buildNotRegisteredReply(findPosyandu(posyanduId)?.name ?? null);
        replied = await sendReply(msg.templateCode, msg.text, null);
      }
      return { handled: false, intent, replyCode, replied };
    }

    // Voice note yang tidak tertranskripsikan (STT absen/gagal): minta diketik, jangan pura-pura paham.
    if (input.audio && !bodyText.trim()) {
      console.info(`[wa-voice] membalas fallback ketik ke ${ParentReplyService.maskPhone(phone)}`);
      const fb = buildVoiceFallbackText();
      const replied = await sendReply(fb.templateCode, fb.text, candidates[0]?.mother_name ?? earlyDraft?.motherName ?? null);
      return { handled: true, intent: "VOICE_FALLBACK", replyCode: "VOICE_FALLBACK", replied };
    }

    // Lengkapi data register via WA: uraikan pesan ibu → klarifikasi → simpan setelah ibu menjawab "ya".
    // Sebelum pemilihan balita generik, agar balasan data tidak terjebak prompt pilih-anak.
    // Tanda bahaya tidak pernah ditelan alur ini (sudah diklasifikasikan paling dulu di atas).
    if (phone && posyanduId && intent !== "DANGER_SIGN") {
      const convNow = getConversation(phone);
      let pending: RegisterDraft | null = null;
      let pendingIsNewRegistration = false;
      if (convNow?.draft_json) {
        try {
          const raw = JSON.parse(convNow.draft_json) as RegisterDraft & { stage?: string; newRegistration?: boolean };
          pendingIsNewRegistration = raw.newRegistration === true;
          // Penanda undangan kosong ({stage:"invited"}) bukan draf klarifikasi.
          // Draf "submitted" (pendaftaran baru terkonfirmasi) juga bukan —
          // ia menunggu bidan, tidak diklarifikasi ulang.
          // Draf lama dari DB tetap disanitasi ulang sebelum dipakai.
          const cleaned = sanitizeRegisterDraft(raw);
          if (raw.stage !== "submitted" && (cleaned.motherName || cleaned.childName || cleaned.dateOfBirth || cleaned.ageText || cleaned.sex || cleaned.rtRw)) pending = cleaned;
        } catch { pending = null; }
      }
      if (pending) {
        const answer = confirmationAnswer(bodyText);
        if (answer === "yes") {
          if (candidates.length === 0) {
            // Pendaftaran BARU (nomor belum punya record anak): draf terkonfirmasi
            // disimpan sebagai "submitted" di sesi WA — bidan mengambilnya lewat
            // form Tambah Data (auto-fill), memeriksa, lalu menyimpan. Bot tidak
            // membuat record anak sendiri.
            const missing = missingNewRegisterFields(pending);
            if (missing.length > 0) {
              setConversationDraft(phone, posyanduId, JSON.stringify({ stage: "invited", invitedAt: now, newRegistration: true }), now);
              const inc = buildRegisterIncompleteText(missing.map((f) => ParentReplyService.NEW_REGISTER_LABELS[f]));
              const replied = await sendReply(inc.templateCode, inc.text, pending.motherName ?? null);
              return { handled: true, intent: "REGISTER_DATA", replyCode: "REGISTER_INCOMPLETE", replied };
            }
            const viaWa = input.audio?.bytes?.length ? "voice" : "text";
            setConversationDraft(phone, posyanduId, JSON.stringify({ ...pending, stage: "submitted", newRegistration: true, submittedAt: now, via: viaWa }), now);
            console.info(`[wa-register] pendaftaran baru terkonfirmasi, menunggu bidan membuka form: fields=${Object.keys(pending).join(",")} via=${viaWa}`);
            audit({
              posyandu_id: posyanduId, actor_type: "SYSTEM", actor_id: null,
              entity_type: "child", entity_id: null, action: "PARENT_REGISTER_SUBMITTED",
              payload: { fields: Object.keys(pending), via: viaWa === "voice" ? "voice-transcript" : "text", new_registration: true, phone_last4: phone.slice(-4), message_id: input.messageId ?? null },
            });
            const th = buildRegisterThanksText(pending.childName);
            const replied = await sendReply(th.templateCode, th.text, pending.motherName ?? null);
            return { handled: true, intent: "REGISTER_CONFIRMED", replyCode: "REGISTER_CONFIRMED", taskId: task?.id, replied };
          }
          const wantedName = pending.childName?.trim().toLowerCase();
          const firstWanted = wantedName?.split(/\s+/)[0];
          const target =
            (wantedName ? candidates.find((c) => (c.child_name ?? "").trim().toLowerCase() === wantedName) : undefined) ??
            (firstWanted ? candidates.find((c) => (c.child_name ?? "").trim().toLowerCase().split(/\s+/)[0] === firstWanted) : undefined) ??
            (candidates.length === 1 ? candidates[0] : null);
          if (!target) {
            setConversationDraft(phone, posyanduId, JSON.stringify({ stage: "invited", invitedAt: now, ...(pendingIsNewRegistration ? { newRegistration: true } : {}) }), now);
            console.info(`[wa-register] nama anak draf tidak cocok dengan catatan untuk ${ParentReplyService.maskPhone(phone)}`);
            const mm = buildRegisterMismatchText();
            const replied = await sendReply(mm.templateCode, mm.text, candidates[0]?.mother_name ?? pending.motherName ?? null);
            return { handled: true, intent: "REGISTER_DATA", replyCode: "REGISTER_MISMATCH", replied };
          }
          const fields = {
            ...(pending.motherName ? { mother_name: pending.motherName } : {}),
            ...(pending.childName ? { child_name: pending.childName } : {}),
            ...(pending.dateOfBirth ? { date_of_birth: pending.dateOfBirth } : {}),
            ...(pending.sex ? { sex: pending.sex } : {}),
            ...(pending.rtRw ? { rt_rw: pending.rtRw } : {}),
          };
          setConversationDraft(phone, posyanduId, null, now);
          const viaWa = input.audio?.bytes?.length ? "voice" : "text";
          setChildPendingRegister(target.id, JSON.stringify({ fields, via: viaWa, submittedAt: now }), now);
          console.info(`[wa-register] data masuk antrean verifikasi bidan child=${target.id.slice(0, 8)} fields=${Object.keys(fields).join(",")} via=${viaWa}`);
          upsertConversation(phone, posyanduId, target.id, now);
          audit({
            posyandu_id: posyanduId, actor_type: "SYSTEM", actor_id: null,
            entity_type: "child", entity_id: target.id, action: "PARENT_REGISTER_SUBMITTED",
            payload: { fields: Object.keys(fields), via: viaWa === "voice" ? "voice-transcript" : "text", message_id: input.messageId ?? null },
          });
          const th = buildRegisterThanksText(target.child_name ?? pending.childName);
          const replied = await sendReply(th.templateCode, th.text, target.mother_name);
          return { handled: true, intent: "REGISTER_CONFIRMED", replyCode: "REGISTER_CONFIRMED", taskId: task?.id, replied };
        }
        if (answer === "no") {
          console.info(`[wa-register] ibu ${ParentReplyService.maskPhone(phone)} menolak klarifikasi — draf dibatalkan, sesi pendataan tetap aktif untuk kirim ulang`);
          setConversationDraft(phone, posyanduId, JSON.stringify({ stage: "invited", invitedAt: now, ...(pendingIsNewRegistration ? { newRegistration: true } : {}) }), now);
          const rt = buildRegisterRetryText(findPosyandu(posyanduId)?.name ?? null);
          const replied = await sendReply(rt.templateCode, rt.text, candidates[0]?.mother_name ?? pending.motherName ?? null);
          return { handled: true, intent: "REGISTER_DATA", replyCode: "REGISTER_RETRY", replied };
        }
        const again = buildRegisterConfirmText(pending);
        const replied = await sendReply(again.templateCode, again.text, candidates[0]?.mother_name ?? pending.motherName ?? null);
        return { handled: true, intent: "REGISTER_DATA", replyCode: "REGISTER_CONFIRM", replied };
      }

      const parsed = await this.registerExtractor.extract(bodyText);
      if (intent === "UNKNOWN" && hasEnoughRegisterData(parsed)) {
        console.info(`[wa-register] draf baru dari ${ParentReplyService.maskPhone(phone)}: fields=${Object.keys(parsed).join(",")} (menunggu klarifikasi ya/salah)`);
        if (candidates.length === 0) {
          // Pendaftaran baru: klarifikasi hanya dimulai bila data lengkap untuk
          // record baru; kurang satu field → sebutkan yang kurang, sesi tetap
          // aktif agar ibu kirim ulang lengkap (bukan terjebak loop klarifikasi).
          const missing = missingNewRegisterFields(parsed);
          if (missing.length > 0) {
            setConversationDraft(phone, posyanduId, JSON.stringify({ stage: "invited", invitedAt: now, newRegistration: true }), now);
            const inc = buildRegisterIncompleteText(missing.map((f) => ParentReplyService.NEW_REGISTER_LABELS[f]));
            const replied = await sendReply(inc.templateCode, inc.text, parsed.motherName ?? null);
            return { handled: true, intent: "REGISTER_DATA", replyCode: "REGISTER_INCOMPLETE", replied };
          }
          setConversationDraft(phone, posyanduId, JSON.stringify({ ...parsed, stage: "confirm", newRegistration: true, invitedAt: now }), now);
        } else {
          setConversationDraft(phone, posyanduId, JSON.stringify({ ...parsed, stage: "confirm" }), now);
        }
        const conf = buildRegisterConfirmText(parsed);
        const replied = await sendReply(conf.templateCode, conf.text, candidates[0]?.mother_name ?? parsed.motherName ?? null);
        return { handled: true, intent: "REGISTER_DATA", replyCode: "REGISTER_CONFIRM", replied };
      }
    }

    if (candidates.length === 0 && posyanduId) {
      // Nomor baru dengan undangan aktif, tapi pesan bukan data register yang
      // bisa diproses (sapaan/teks tak cukup): arahkan mengisi data. Tanda
      // bahaya tetap ditangani sebagai keadaan darurat — tanpa record anak
      // tidak bisa dibuat tugas/rujukan, jadi bot mengarahkan ke IGD dan
      // mencatatnya di audit untuk bidan.
      if (intent === "DANGER_SIGN") {
        const reply = buildMotherReply("DANGER_SIGN", {
          motherName: earlyDraft?.motherName ?? null,
          childAlias: "anak Ibu",
          bidanName: findUserByRole(posyanduId, "BIDAN")?.display_name ?? null,
          posyanduName: findPosyandu(posyanduId)?.name ?? null,
        });
        const replied = await sendReply(reply.templateCode, reply.text, earlyDraft?.motherName ?? null);
        audit({
          posyandu_id: posyanduId, actor_type: "SYSTEM", actor_id: null,
          entity_type: "child", entity_id: null, action: "PARENT_REPLY_RECORDED",
          payload: { intent, reply_code: replyCode, new_registration: true, phone_last4: phone?.slice(-4) ?? null, message_id: input.messageId ?? null },
          decision_reason: bodyText.trim().slice(0, 160) || null,
        });
        return { handled: true, intent, replyCode, replied };
      }
      const rt = buildRegisterRetryText(findPosyandu(posyanduId)?.name ?? null);
      const replied = await sendReply(rt.templateCode, rt.text, earlyDraft?.motherName ?? null);
      return { handled: true, intent: "REGISTER_DATA", replyCode: "REGISTER_RETRY", replied };
    }

    // Pemilihan balita untuk ibu dengan >1 anak (tanda bahaya dilewati —
    // langsung ditangani untuk balita pertama/tugas terakhir).
    // Pengecualian: konfirmasi/jadwal-ulang/bahaya mengikat ke balita dari
    // tugas terakhir yang di-dispatch ke nomor ini (balasan atas pengingat
    // spesifik itu), bukan menebak urutan abjad.
    let child = candidates[0];
    const preTask = task ?? (phone && posyanduId ? findLatestTaskByMotherPhone(phone, posyanduId) : null);
    const taskChild = preTask ? candidates.find((c) => c.id === preTask.child_id) : null;
    const boundByTask = !!taskChild && ["VISIT_OK", "POSYANDU_OK", "RESCHEDULE", "DANGER_SIGN"].includes(intent);
    // Balasan angka saat bot SEDANG menunggu pilihan anak adalah pilihan itu,
    // bukan intent "1"/"2" — state percakapan (child_id null) menang.
    const pickMatch = bodyText.trim().match(/^(\d{1,2})$/);
    const pickIdx = pickMatch ? Number(pickMatch[1]) - 1 : -1;
    const convBefore = phone ? getConversation(phone) : null;
    if (convBefore && convBefore.child_id === null && pickIdx >= 0 && pickIdx < candidates.length) {
      child = candidates[pickIdx];
    } else if (boundByTask) {
      child = taskChild;
      task = preTask;
    } else if (candidates.length > 1 && intent !== "DANGER_SIGN") {
      const conv = phone ? getConversation(phone) : null;
      const selected = conv ? candidates.find((c) => c.id === conv.child_id) : null;
      const pick = bodyText.trim().match(/^(\d{1,2})$/);
      const pickedIdx = pick ? Number(pick[1]) - 1 : -1;
      if (selected) {
        child = selected;
      } else if (pickedIdx >= 0 && pickedIdx < candidates.length) {
        child = candidates[pickedIdx];
      } else {
        if (phone) upsertConversation(phone, posyanduId, null, now);
        const prompt = buildSelectChildReply({
          motherName: candidates[0].mother_name,
          childAliases: candidates.map((c) => c.child_alias),
        });
        const replied = await sendReply(prompt.templateCode, prompt.text, candidates[0].mother_name);
        return { handled: true, intent: "SELECT_CHILD", replyCode: "PILIH_ANAK", taskId: task?.id, replied };
      }
    }
    if (phone && posyanduId) upsertConversation(phone, posyanduId, child.id, now);

    if (!task && phone && posyanduId) {
      task = findLatestTaskByChild(child.id, posyanduId) ?? findLatestTaskByMotherPhone(phone, posyanduId);
    }

    if (task) recordMessageReply(task.id, replyCode, now);

    if (intent === "RESCHEDULE" && task) {
      updateTaskStatus(task.id, "RESCHEDULED", { completed_at: now });
    } else if (intent === "DANGER_SIGN" && posyanduId) {
      if (task) updateTaskStatus(task.id, "ESCALATED", { completed_at: now });
      insertReferral({
        id: uuid(), posyandu_id: posyanduId, cycle_id: task?.cycle_id ?? latestCycle(posyanduId)?.id ?? null,
        child_id: child.id, source_task_id: task?.id ?? null,
        reason: `Tanda bahaya dilaporkan ibu via WhatsApp: ${bodyText.trim().slice(0, 160)}`,
        status: "PENDING_MIDWIFE_APPROVAL", created_at: now, updated_at: now,
      });
    }

    // Jawaban bot dari data nyata posyandu.
    const posyandu = posyanduId ? findPosyandu(posyanduId) : null;
    let scheduleLabel: string | null = null;
    try {
      const cfg = JSON.parse(posyandu?.scan_config ?? "{}");
      if (typeof cfg.posyandu_schedule === "string" && cfg.posyandu_schedule.trim()) scheduleLabel = cfg.posyandu_schedule;
    } catch { /* konfigurasi tidak valid → fallback generik */ }
    const latestMeasurement = listMeasurementsByChild(child.id)[0];
    const reply = buildMotherReply(intent, {
      motherName: child.mother_name,
      childAlias: child.child_alias,
      kaderName: task?.assigned_kader_id ? (findUserById(task.assigned_kader_id)?.display_name ?? null) : null,
      bidanName: posyanduId ? (findUserByRole(posyanduId, "BIDAN")?.display_name ?? null) : null,
      posyanduName: posyandu?.name ?? null,
      scheduleLabel,
      latestWeightKg: latestMeasurement?.weight_kg ?? null,
      latestMeasuredDate: latestMeasurement?.measured_date ?? null,
      immunizations: listImmunizationsByChild(child.id),
    });
    // Balasan "terima kasih, pesan diteruskan" hanya SEKALI per nomor — pesan
    // berikutnya tetap tercatat/audit untuk bidan, tapi bot tidak membalas lagi.
    let replied = false;
    let repliedTemplate: string | null = reply.templateCode;
    let forwardedThanksSkipped = false;
    if (intent === "UNKNOWN" && phone && posyanduId) {
      const convNow = getConversation(phone);
      const alreadyGreeted =
        Boolean(convNow?.forward_greeted_at) ||
        (child.mother_name ? hasSentTemplateTo(posyanduId, "PARENT_REPLY_FORWARDED", child.mother_name) : false);
      if (alreadyGreeted) {
        forwardedThanksSkipped = true;
        repliedTemplate = null;
        console.info(`[wa] balasan terima-kasih dilewati untuk ${ParentReplyService.maskPhone(phone)} (sudah pernah) — pesan tetap tercatat`);
      } else {
        replied = await sendReply(reply.templateCode, reply.text, child.mother_name);
        markForwardGreeted(phone, posyanduId, now);
      }
    } else {
      replied = await sendReply(reply.templateCode, reply.text, child.mother_name);
    }

    audit({
      posyandu_id: posyanduId as string, actor_type: "SYSTEM", actor_id: null,
      entity_type: "visit_task", entity_id: task?.id ?? child.id, action: "PARENT_REPLY_RECORDED",
      payload: {
        intent, reply_code: replyCode, via: input.taskId ? "endpoint" : "baileys",
        message_id: input.messageId ?? null, replied_template: repliedTemplate,
        ...(forwardedThanksSkipped ? { forwarded_thanks_skipped: true } : {}),
      },
      decision_reason: intent === "DANGER_SIGN" || intent === "RESCHEDULE" ? bodyText.trim().slice(0, 160) : null,
    });
    return { handled: true, intent, replyCode, taskId: task?.id, replied };
  }

  /** Pintasan untuk callback masuk Baileys (resolusi balita dari nomor pengirim). */
  async handleByPhone(fromPhone: string, body: string, messageId?: string | null, audio?: { bytes: Uint8Array; mimeType?: string } | null) {
    return this.handle({ fromPhone, body, messageId: messageId ?? null, audio: audio ?? null });
  }

}
