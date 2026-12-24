import { audit } from "@server/modules/shared/repository/audit";
import {
  findPosyandu,
  mergePosyanduMessageTemplate,
  mergePosyanduScanConfig,
} from "@server/modules/shared/repository/posyandus";
import {
  getKaderAssignment,
  listKaderAssignmentsWithLabel,
  updateKaderAssignment,
  type KaderAssignmentRow,
  type UserRow,
} from "@server/modules/users/repository/users";
import {
  mergeScanConfigPatch,
  parseScanConfig,
  validateReminderTemplate,
  validateScanConfigPatch,
  type ScanWeights,
} from "@server/modules/settings/domain/bidanSettings";
import { normalizeRtRw } from "@server/modules/messages/domain/parentRegister";
import type { PosyanduScheduleRule } from "@shared/posyanduSchedule";
import { DomainError } from "@server/modules/shared/service/workflowService";

/** DTO Pengaturan bidan (Tahap 0) — kunci snake_case mengikuti storage scan_config. */
export interface BidanSettings {
  scan_config: {
    absent_months_trigger: number;
    weekly_visit_capacity_per_kader: number;
    posyandu_schedule: string | null;
    posyandu_schedule_rule: PosyanduScheduleRule | null;
    weights: ScanWeights;
  };
  message_templates: { REMINDER_PARENT: string; PRE_REMINDER_PARENT: string };
  kader_assignments: KaderAssignmentRow[];
}

const DEFAULT_REMINDER_TEMPLATE =
  "Assalamu'alaikum Bu {mother}, saya {kader} dari Posyandu. Anak Ibu belum tercatat ditimbang bulan ini. Balas 1 untuk kunjungan, 2 untuk posyandu.";

export const DEFAULT_PRE_REMINDER_TEMPLATE =
  "Assalamu'alaikum Bu {mother}, saya {kader} dari Posyandu. Mengingatkan, posyandu untuk {child} pada {date}. Jangan lupa bawa Buku KIA ya, Bu. Sampai jumpa!";

function parseTemplates(
  raw: string | null | undefined,
): Record<string, string> {
  try {
    const parsed: unknown = JSON.parse(raw ?? "{}");
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const out: Record<string, string> = {};
      for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
        if (typeof v === "string") out[k] = v;
      }
      return out;
    }
  } catch {
    // jatuh ke bawaan di bawah
  }
  return {};
}

/** Seluruh pengaturan Tahap 0 dalam satu DTO untuk halaman Pengaturan bidan. */
export function getBidanSettings(actor: UserRow): BidanSettings {
  const posyandu = findPosyandu(actor.posyandu_id);
  const resolved = parseScanConfig(posyandu?.scan_config);
  const templates = parseTemplates(posyandu?.message_templates);
  return {
    scan_config: {
      absent_months_trigger: resolved.absentMonthsTrigger,
      weekly_visit_capacity_per_kader: resolved.weeklyVisitCapacityPerKader,
      posyandu_schedule: resolved.posyanduSchedule,
      posyandu_schedule_rule: resolved.posyanduScheduleRule,
      weights: resolved.weights,
    },
    message_templates: {
      REMINDER_PARENT: templates.REMINDER_PARENT ?? DEFAULT_REMINDER_TEMPLATE,
      PRE_REMINDER_PARENT:
        templates.PRE_REMINDER_PARENT ?? DEFAULT_PRE_REMINDER_TEMPLATE,
    },
    kader_assignments: listKaderAssignmentsWithLabel(actor.posyandu_id),
  };
}

/**
 * Simpan perubahan aturan pindaian bidan. Nilai tervalidasi di domain
 * (rentang ambang/bobot) sebelum merge — perubahan berlaku pada run
 * agen berikutnya karena scanner membaca scan_config setiap run.
 */
export function updateScanConfig(
  actor: UserRow,
  input: unknown,
): BidanSettings {
  const checked = validateScanConfigPatch(input);
  if ("error" in checked) throw new DomainError(400, checked.error);
  const posyandu = findPosyandu(actor.posyandu_id);
  if (!posyandu) throw new DomainError(404, "Posyandu tidak ditemukan");
  let current: Record<string, unknown> = {};
  try {
    current = JSON.parse(posyandu.scan_config ?? "{}") as Record<
      string,
      unknown
    >;
  } catch {
    current = {};
  }
  mergePosyanduScanConfig(
    actor.posyandu_id,
    mergeScanConfigPatch(current, checked.patch),
  );
  audit({
    posyandu_id: actor.posyandu_id,
    actor_type: "MIDWIFE",
    actor_id: actor.id,
    entity_type: "posyandu",
    entity_id: actor.posyandu_id,
    action: "SCAN_CONFIG_UPDATED",
    payload: { patch: checked.patch },
  });
  return getBidanSettings(actor);
}

/** Simpan template pengingat yang disetujui bidan (dipakai dispatch & pengingat kader). */
export function updateMessageTemplate(
  actor: UserRow,
  input: { code?: string; text: string },
): BidanSettings {
  const code = input.code ?? "REMINDER_PARENT";
  if (code !== "REMINDER_PARENT" && code !== "PRE_REMINDER_PARENT") {
    throw new DomainError(400, `Template tidak dikenal: ${code}`);
  }
  const checked = validateReminderTemplate(input.text);
  if ("error" in checked) throw new DomainError(400, checked.error);
  mergePosyanduMessageTemplate(actor.posyandu_id, code, checked.text);
  audit({
    posyandu_id: actor.posyandu_id,
    actor_type: "MIDWIFE",
    actor_id: actor.id,
    entity_type: "posyandu",
    entity_id: actor.posyandu_id,
    action: "MESSAGE_TEMPLATE_UPDATED",
    payload: { code, length: checked.text.length },
  });
  return getBidanSettings(actor);
}

/**
 * Ubah penugasan kader ↔ RT/dasawisma oleh bidan. Run agen berikutnya
 * menugaskan tugas berdasarkan RT anak lewat penugasan terbaru ini.
 */
export function updateKaderAssignmentForBidan(
  actor: UserRow,
  assignmentId: string,
  input: { rt_rw: string; dasawisma?: string | null },
): BidanSettings {
  const existing = getKaderAssignment(assignmentId, actor.posyandu_id);
  if (!existing) throw new DomainError(404, "Penugasan kader tidak ditemukan");
  const rtRaw = (input.rt_rw ?? "").trim().replace(/\s+/g, " ");
  const rtRw = normalizeRtRw(rtRaw) ?? (rtRaw.length >= 2 ? rtRaw : null);
  if (!rtRw)
    throw new DomainError(400, "RT/RW wajib diisi. Contoh: RT 01/RW 05");
  const dasawisma = input.dasawisma?.trim().slice(0, 40) || null;
  const clash = listKaderAssignmentsWithLabel(actor.posyandu_id).some(
    (a) =>
      a.id !== assignmentId &&
      a.kader_user_id === existing.kader_user_id &&
      a.rt_rw === rtRw &&
      (a.dasawisma ?? null) === dasawisma,
  );
  if (clash) {
    throw new DomainError(
      409,
      "Kader ini sudah punya penugasan yang sama untuk RT/dasawisma itu",
    );
  }
  updateKaderAssignment(assignmentId, actor.posyandu_id, {
    rt_rw: rtRw,
    dasawisma,
  });
  audit({
    posyandu_id: actor.posyandu_id,
    actor_type: "MIDWIFE",
    actor_id: actor.id,
    entity_type: "kader_assignment",
    entity_id: assignmentId,
    action: "KADER_ASSIGNMENT_UPDATED",
    payload: {
      kader_user_id: existing.kader_user_id,
      from: { rt_rw: existing.rt_rw, dasawisma: existing.dasawisma },
      to: { rt_rw: rtRw, dasawisma },
    },
  });
  return getBidanSettings(actor);
}
