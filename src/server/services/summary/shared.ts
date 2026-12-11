import {
  nextReferralAction,
  referralSourceLabel,
  referralStepIndex,
} from "../../domain/referral";
import { listRecentAudit } from "../../repositories/audit";

export function parse(v: unknown): any {
  if (typeof v !== "string") return v;
  try {
    return JSON.parse(v);
  } catch {
    return v;
  }
}

/**
 * DTO rujukan untuk UI: status mentah + turunan domain (langkah stepper,
 * aksi berikutnya yang sah, sumber, tujuan Puskesmas).
 * UI tinggal me-render — tidak menghitung alur sendiri.
 */
export function enrichReferral(r: any, puskesmasName: string | null) {
  return {
    ...r,
    step_index: referralStepIndex(r.status),
    next_action: nextReferralAction(r.status),
    source_label: referralSourceLabel(r),
    destination_puskesmas: puskesmasName ?? "Puskesmas",
  };
}

const AUDIT_ACTOR_LABEL: Record<string, string> = {
  AI_AGENT: "Agen",
  MIDWIFE: "Bidan",
  KADER: "Kader",
  SYSTEM: "Sistem",
};

const AUDIT_ACTION_LABEL: Record<string, string> = {
  IMPORT_CONFIRMED: "Impor data dikonfirmasi",
  SCAN_COMPLETED: "Pindaian layanan terlewat selesai",
  TASK_APPROVED: "Tugas kunjungan disetujui",
  TASK_POSTPONED: "Tugas kunjungan ditunda",
  CYCLE_DISPATCHED: "Tugas dikirim ke kader",
  OUTCOME_RECORDED: "Hasil kunjungan kader dicatat",
  FOLLOWUP_SENT: "Draf tindak lanjut dikirim ke ibu",
  MOTHER_PHONE_UPDATED: "Nomor WA ibu dicatat",
  REGISTER_INVITE_SENT: "Undangan isi data WA dikirim ke ibu",
  PARENT_REGISTER_SUBMITTED: "Data register dari WA menunggu verifikasi bidan",
  REGISTER_UPDATE_APPROVED: "Perubahan data WA disetujui bidan",
  REGISTER_UPDATE_REJECTED: "Perubahan data WA ditolak bidan",
  REFERRAL_CREATED: "Kandidat rujukan dibuat",
  REFERRAL_APPROVED: "Rujukan disetujui bidan",
  REFERRAL_REJECTED: "Rujukan ditolak bidan",
  REFERRAL_SENT_TO_PUSKESMAS: "Rujukan dikirim ke Puskesmas",
  REFERRAL_RESOLVED: "Rujukan ditandai selesai ditangani",
  IMMUNIZATION_STATUS_UPDATED: "Status vaksin diubah bidan",
  CYCLE_CLOSED: "Siklus ditutup",
};

/** Jejak audit terakhir sebagai label UI yang siap render. */
export function toAuditTrail(posyanduId: string) {
  return listRecentAudit(posyanduId, 10).map((a) => ({
    actor_label: AUDIT_ACTOR_LABEL[a.actor_type] ?? a.actor_type,
    action_label: AUDIT_ACTION_LABEL[a.action] ?? a.action.replace(/_/g, " "),
    decision_reason: a.decision_reason,
    created_at: a.created_at,
  }));
}
