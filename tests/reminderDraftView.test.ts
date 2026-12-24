import { describe, expect, test } from "bun:test";
import {
  deliveryLabel,
  toReminderDraftView,
} from "@server/modules/shared/service/workflow/reminderDraft";
import { draftViewFromTask } from "@client/features/bidan/agent-trace/reminderDraftView";
import { OUTBOX_SIMULASI_LABEL } from "@shared/reminderDraftLabels";

/** Kontrak DTO draf pengingat untuk UI: bahasa Indonesia tanpa kode mentah. */
describe("toReminderDraftView & deliveryLabel (UNIDA-530)", () => {
  const row = {
    id: "task-1",
    child_alias: "BAL-001",
    reminder_draft: "Assalamu'alaikum Ibu, pengingat layanan.",
    reminder_follow_up_reason: "TIDAK_DITIMBANG",
    reminder_draft_status: "PENDING_MIDWIFE_APPROVAL",
    reminder_draft_source: "LLM_TOOL",
    priority_score: 60,
    reminder_draft_edited_by: null,
    reminder_draft_edited_at: null,
    reminder_rejected_reason: null,
  };

  test("label siap tampil, tanpa kode teknis atau long dash", () => {
    const view = toReminderDraftView(row);
    expect(view).toEqual({
      task_id: "task-1",
      child_alias: "BAL-001",
      draf: "Assalamu'alaikum Ibu, pengingat layanan.",
      alasan_tindak_lanjut: "Penimbangan belum tercatat",
      status: "Menunggu persetujuan bidan",
      sumber: "Draf dari agen",
      prioritas: 60,
      diedit_oleh: null,
      diedit_pada: null,
      alasan_penolakan: null,
      pengiriman: "Menunggu persetujuan, belum ada pesan masuk outbox",
    });
    expect(JSON.stringify(view)).not.toMatch(
      /PENDING_MIDWIFE_APPROVAL|LLM_TOOL|—/,
    );
  });

  test("status ditolak dan disetujui dibedakan dengan jelas", () => {
    const rejected = toReminderDraftView({
      ...row,
      reminder_draft_status: "REJECTED",
      reminder_rejected_reason: "Perlu verifikasi",
    });
    expect(rejected.status).toBe("Ditolak bidan");
    expect(rejected.alasan_penolakan).toBe("Perlu verifikasi");
    expect(rejected.pengiriman).toContain("tidak ada pesan masuk outbox");

    const approved = toReminderDraftView({
      ...row,
      reminder_draft_status: "APPROVED",
      reminder_draft_source: "MIDWIFE_EDITED",
    });
    expect(approved.status).toBe("Disetujui bidan");
    expect(approved.sumber).toBe("Diedit bidan");
    expect(approved.pengiriman).toBe(OUTBOX_SIMULASI_LABEL);
  });

  test("label status, alasan, dan pengiriman identik di jalur aksi, GET, dan reload", () => {
    for (const status of [
      "PENDING_MIDWIFE_APPROVAL",
      "EDITED",
      "REJECTED",
      "APPROVED",
    ]) {
      const task = {
        ...row,
        reminder_draft_status: status,
        reminder_rejected_reason:
          status === "REJECTED" ? "Data perlu diverifikasi" : null,
      };
      const server = toReminderDraftView(task);
      const client = draftViewFromTask(task);
      expect(client).not.toBeNull();
      expect(client?.status).toBe(server.status);
      expect(client?.sumber).toBe(server.sumber);
      expect(client?.alasan_tindak_lanjut).toBe(server.alasan_tindak_lanjut);
      expect(client?.pengiriman).toBe(server.pengiriman);
    }
    expect(
      toReminderDraftView({ ...row, reminder_draft_status: "APPROVED" })
        .pengiriman,
    ).toBe(deliveryLabel("simulated", 0, 1));
  });

  test("label pengiriman jujur: outbox simulasi tidak diklaim terkirim", () => {
    expect(deliveryLabel("simulated", 0, 2)).toBe(
      "Tercatat di outbox simulasi, belum terkirim ke WhatsApp",
    );
    expect(deliveryLabel("baileys", 0, 1)).toBe(
      "Tercatat di outbox, belum terkirim ke WhatsApp",
    );
    expect(deliveryLabel("baileys", 2, 0)).toBe("Terkirim ke WhatsApp");
    expect(deliveryLabel("simulated", 0, 0)).toBe(
      "Tidak ada pesan yang masuk outbox",
    );
  });
});
