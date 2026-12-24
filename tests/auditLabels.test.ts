import { describe, expect, test } from "bun:test";
import { AUDIT_ACTION_LABEL } from "@server/modules/summary/service/summary/shared";

/**
 * Setiap action audit yang ditulis server (grep `action: "..."` di
 * src/server/services) wajib punya label bahasa manusia. Fallback
 * `action.replace(/_/g, " ")` menghasilkan KODE KAPITAL — bila test ini
 * merah, tambahkan label baru ke AUDIT_ACTION_LABEL, jangan biarkan
 * kode mentah tampil ke bidan/kader.
 */
const SERVER_ACTIONS = [
  "ANTIGEN_CATALOG_UPDATED",
  "CHILD_CREATED",
  "CHILD_PROFILE_UPDATED",
  "CYCLE_CLOSED",
  "CYCLE_DISPATCHED",
  "CYCLE_EXPORTED",
  "FOLLOWUP_SENT",
  "IMMUNIZATION_CREATED",
  "IMMUNIZATION_STATUS_UPDATED",
  "IMPORT_CONFIRMED",
  "IMPORT_UPLOADED",
  "KADER_ASSIGNMENT_UPDATED",
  "KADER_PARENT_MESSAGE_SENT",
  "LOGIN_FAILED",
  "LOGIN_LOCKED",
  "LOGIN_SUCCESS",
  "LOGOUT",
  "MESSAGE_TEMPLATE_UPDATED",
  "PASSWORD_CHANGED",
  "PASSWORD_CHANGE_FAILED",
  "MOTHER_PHONE_UPDATED",
  "OUTCOME_RECORDED",
  "PARENT_REGISTER_SUBMITTED",
  "PARENT_REPLY_RECORDED",
  "PRE_REMINDERS_SENT",
  "REFERRAL_APPROVED",
  "REFERRAL_CREATED",
  "REFERRAL_REJECTED",
  "REFERRAL_RESOLVED",
  "REFERRAL_SENT_TO_PUSKESMAS",
  "REGISTER_INVITE_SENT",
  "REMINDER_DRAFT_APPROVED",
  "REMINDER_DRAFT_EDITED",
  "REMINDER_DRAFT_REJECTED",
  "SCAN_COMPLETED",
  "SCAN_CONFIG_UPDATED",
  "TASK_APPROVED",
  "TASK_DISPATCHED",
  "TASK_POSTPONED",
];

describe("label audit untuk UI", () => {
  test("semua action server punya label manusia, bukan kode mentah", () => {
    for (const action of SERVER_ACTIONS) {
      const label = AUDIT_ACTION_LABEL[action];
      expect(label, action).toBeTruthy();
      expect(label).not.toBe(action.replace(/_/g, " "));
      expect(label).toMatch(/[a-z]/);
    }
  });

  test("balasan ibu terbaca sebagai bahasa, bukan PARENT REPLY RECORDED", () => {
    expect(AUDIT_ACTION_LABEL.PARENT_REPLY_RECORDED).toBe(
      "Balasan ibu tercatat",
    );
  });
});
