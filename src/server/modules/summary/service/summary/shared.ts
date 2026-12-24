import {
  nextReferralAction,
  referralSourceLabel,
  referralStepIndex,
} from "@server/modules/referrals/domain/referral";
import { listRecentAudit } from "@server/modules/shared/repository/audit";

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
  ANON: "Percobaan masuk tak dikenal",
  MIDWIFE: "Bidan",
  KADER: "Kader",
  SYSTEM: "Sistem",
};

/**
 * Label bahasa manusia untuk setiap action audit yang ditulis server.
 * Action baru WAJIB ditambah di sini — fallback di bawah hanya jaring
 * pengaman (kode mentah), bukan tampilan yang diharapkan user. Test di
 * tests/auditLabels.test.ts menjaga daftar ini tetap lengkap.
 */
export const AUDIT_ACTION_LABEL: Record<string, string> = {
  ANTIGEN_CATALOG_UPDATED: "Katalog vaksin diubah bidan",
  CHILD_CREATED: "Data anak baru disimpan",
  CHILD_PROFILE_UPDATED: "Profil anak diperbarui",
  CYCLE_CLOSED: "Siklus ditutup",
  CYCLE_DISPATCHED: "Tugas dikirim ke kader",
  CYCLE_EXPORTED: "Hasil siklus diekspor ke CSV",
  FOLLOWUP_SENT: "Draf tindak lanjut dikirim ke ibu",
  IMMUNIZATION_CREATED: "Imunisasi baru dicatat",
  IMMUNIZATION_STATUS_UPDATED: "Status vaksin diubah bidan",
  IMPORT_CONFIRMED: "Impor data dikonfirmasi",
  IMPORT_UPLOADED: "File register diunggah bidan",
  KADER_ASSIGNMENT_UPDATED: "Penugasan kader diubah bidan",
  KADER_PARENT_MESSAGE_SENT: "Pengingat kader ke ibu terkirim",
  LOGIN_FAILED: "Percobaan masuk gagal",
  LOGIN_LOCKED: "Percobaan masuk dikunci sementara",
  LOGIN_SUCCESS: "Berhasil masuk",
  LOGOUT: "Keluar dari aplikasi",
  PASSWORD_CHANGED: "Kata sandi diganti",
  PASSWORD_CHANGE_FAILED: "Percobaan ganti kata sandi ditolak",
  MESSAGE_TEMPLATE_UPDATED: "Template pengingat diubah bidan",
  MOTHER_PHONE_UPDATED: "Nomor WA ibu dicatat",
  OUTCOME_RECORDED: "Hasil kunjungan kader dicatat",
  PARENT_REGISTER_SUBMITTED: "Data register dari WA menunggu verifikasi bidan",
  PARENT_REGISTER_UPDATED: "Data anak diperbarui dari WA",
  PARENT_REPLY_RECORDED: "Balasan ibu tercatat",
  PRE_REMINDERS_SENT: "Pengingat hari posyandu dikirim",
  REGISTER_INVITE_SENT: "Undangan isi data WA dikirim ke ibu",
  REGISTER_UPDATE_APPROVED: "Perubahan data WA disetujui bidan",
  REGISTER_UPDATE_REJECTED: "Perubahan data WA ditolak bidan",
  REFERRAL_CREATED: "Kandidat rujukan dibuat",
  REFERRAL_APPROVED: "Rujukan disetujui bidan",
  REFERRAL_REJECTED: "Rujukan ditolak bidan",
  REFERRAL_RESOLVED: "Rujukan ditandai selesai ditangani",
  REFERRAL_SENT_TO_PUSKESMAS: "Rujukan dikirim ke Puskesmas",
  REMINDER_DRAFT_APPROVED: "Draf pengingat disetujui bidan",
  REMINDER_DRAFT_EDITED: "Draf pengingat diedit bidan",
  REMINDER_DRAFT_REJECTED: "Usulan pengingat ditolak bidan",
  SCAN_COMPLETED: "Pindaian layanan terlewat selesai",
  SCAN_CONFIG_UPDATED: "Aturan pindaian diubah bidan",
  TASK_APPROVED: "Tugas kunjungan disetujui",
  TASK_DISPATCHED: "Tugas kunjungan dikirim ke kader",
  TASK_POSTPONED: "Tugas kunjungan ditunda",
};

/** Jejak audit terakhir sebagai label UI yang siap render. */
export function toAuditTrail(posyanduId: string) {
  return listRecentAudit(posyanduId, 100).map((a) => ({
    actor_label: AUDIT_ACTOR_LABEL[a.actor_type] ?? a.actor_type,
    action_label: AUDIT_ACTION_LABEL[a.action] ?? a.action.replace(/_/g, " "),
    decision_reason: a.decision_reason,
    created_at: a.created_at,
  }));
}
