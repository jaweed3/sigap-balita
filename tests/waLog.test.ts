import { describe, expect, test } from "bun:test";
import {
  countWaAttention,
  deliveryStatus,
  filterWaMessages,
  groupWaMessagesByDay,
  templateLabel,
  type WaLogMessage,
} from "@client/features/bidan/visits/waLog";

const msg = (over: Partial<WaLogMessage> = {}): WaLogMessage => ({
  id: "m1",
  recipient_type: "PARENT",
  recipient_pseudonym: "Diah",
  template_code: "REMINDER_PARENT",
  rendered_body: "Assalamu'alaikum Bu Diah, balas 1 atau 2 ya.",
  channel: "WHATSAPP_BAILEYS",
  status: "SENT",
  sent_at: "2026-12-12T02:00:00.000Z",
  created_at: "2026-12-12T02:00:00.000Z",
  ...over,
});

describe("waLogCounts/countWaAttention", () => {
  test("bahaya & belum terkirim masuk perhatian; simulasi tidak", () => {
    const list = [
      msg({ id: "a", reply_code: "DANGER", reply_body: "anak sesak" }),
      msg({ id: "b", status: "QUEUED_NOT_SENT", channel: "WA_OUTBOX" }),
      msg({
        id: "c",
        status: "QUEUED_SIMULATED",
        channel: "SIMULATED_WHATSAPP",
      }),
      msg({ id: "d", reply_code: "1" }),
      msg({ id: "e" }),
    ];
    expect(countWaAttention(list)).toBe(2);
  });

  test("belum dibalas hanya pengingat/undangan ke ibu yang belum dibalas", () => {
    const list = [
      msg({ id: "a" }),
      msg({ id: "b", reply_code: "2" }),
      msg({ id: "c", recipient_type: "KADER", template_code: "TASK_ASSIGNED" }),
      msg({ id: "d", template_code: "FOLLOWUP_PARENT" }),
      msg({ id: "e", template_code: "REGISTER_INVITE" }),
      msg({ id: "f", status: "QUEUED_NOT_SENT" }),
    ];
    const unreplied = filterWaMessages(list, "unreplied", "").map((m) => m.id);
    expect(unreplied).toEqual(["a", "e"]);
  });
});

describe("filterWaMessages", () => {
  test("filter perhatian & pencarian nama anak/isi balasan", () => {
    const list = [
      msg({
        id: "a",
        child_name: "Aira",
        reply_code: "RESCHEDULE",
        reply_body: "besok ya Bu",
      }),
      msg({ id: "b", child_name: "Bima", rendered_body: "halo Bu Sari" }),
    ];
    expect(filterWaMessages(list, "replied", "").map((m) => m.id)).toEqual([
      "a",
    ]);
    expect(filterWaMessages(list, "all", "aira").map((m) => m.id)).toEqual([
      "a",
    ]);
    expect(filterWaMessages(list, "all", "besok ya").map((m) => m.id)).toEqual([
      "a",
    ]);
    expect(filterWaMessages(list, "all", "sari").map((m) => m.id)).toEqual([
      "b",
    ]);
    expect(filterWaMessages(list, "attention", "").length).toBe(0);
  });
});

describe("templateLabel & deliveryStatus", () => {
  test("label polos tanpa kode mentah untuk yang dikenal", () => {
    expect(templateLabel("TASK_ASSIGNED")).toBe("Tugas ke kader");
    expect(templateLabel("REMINDER_PARENT")).toContain("Pengingat");
    expect(templateLabel("PARENT_REPLY_SCHEDULE")).toBe("Balasan otomatis bot");
    expect(templateLabel("REGISTER_CONFIRM")).toBe("Pendaftaran via WA");
  });

  test("belum terkirim dibedakan dari tercatat (simulasi)", () => {
    expect(deliveryStatus(msg({ status: "QUEUED_NOT_SENT" })).label).toBe(
      "Belum terkirim",
    );
    expect(deliveryStatus(msg({ status: "QUEUED_SIMULATED" })).label).toBe(
      "Tercatat (simulasi)",
    );
    expect(deliveryStatus(msg()).label).toBe("Terkirim via WhatsApp");
  });
});

describe("groupWaMessagesByDay", () => {
  test("hari ini/kemarin diberi label dan urutan input dipertahankan", () => {
    const now = new Date(2026, 11, 12, 12, 0, 0);
    const list = [
      msg({ id: "a", sent_at: new Date(2026, 11, 12, 9, 0).toISOString() }),
      msg({ id: "b", sent_at: new Date(2026, 11, 11, 15, 0).toISOString() }),
      msg({ id: "c", sent_at: new Date(2026, 11, 12, 8, 0).toISOString() }),
    ];
    const groups = groupWaMessagesByDay(list, now);
    expect(groups.map((g) => g.items.map((m) => m.id))).toEqual([
      ["a", "c"],
      ["b"],
    ]);
    expect(groups[0].label).toContain("Hari ini");
    expect(groups[1].label).toContain("Kemarin");
  });
});
