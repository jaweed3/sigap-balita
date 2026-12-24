import { describe, expect, test } from "bun:test";
import { buildMotherReply } from "@server/modules/messages/domain/parentBot";
import { baseCtx } from "./helpers/parentBotContext";

describe("buildMotherReply — berat, jadwal & status", () => {
  test("berat & jadwal memakai data yang diberikan", () => {
    const w = buildMotherReply("CHECK_WEIGHT", baseCtx).text;
    expect(w).toContain("9.4 kg");
    expect(w).toContain("sebelumnya 9.1 kg");
    expect(w).toContain("Bulan ini belum ada catatan timbang");
    expect(buildMotherReply("CHECK_SCHEDULE", baseCtx).text).toContain(
      "Sabtu pertama",
    );
    expect(
      buildMotherReply("CHECK_SCHEDULE", { ...baseCtx, scheduleLabel: null })
        .text,
    ).toContain("tiap bulan");
  });

  test("status: ringkasan faktual tanpa menilai normal/tidak", () => {
    const r = buildMotherReply("CHECK_STATUS", baseCtx);
    expect(r.templateCode).toBe("PARENT_REPLY_STATUS");
    expect(r.text).toContain("tidak bisa menilai");
    expect(r.text).toContain("9.4 kg pada 2026-11-06");
    expect(r.text).toContain("tinggi 78 cm");
    expect(r.text).toContain(
      "sebelumnya 9.1 kg pada 2026-10-06 (selisih 0.3 kg)",
    );
    expect(r.text).toContain("Bulan ini belum ada catatan timbang");
    expect(r.text).toContain(
      "berikutnya DPT-HB-Hib 2 (jatuh tempo 2026-12-03)",
    );
    expect(r.text).toContain("terlewat: Campak");
    expect(r.text).toContain("Sabtu pertama");
    expect(r.text).toContain("Bidan Ratna");
    expect(r.text).toContain("Buku KIA");
    expect(r.text).not.toContain("status gizinya baik");
    expect(r.text).not.toContain("normal ya");
  });

  test("status tanpa data & sudah tercatat bulan ini ditangani", () => {
    const empty = buildMotherReply("CHECK_STATUS", {
      ...baseCtx,
      latestWeightKg: null,
      latestMeasuredDate: null,
      latestHeightCm: null,
      previousWeightKg: null,
      previousMeasuredDate: null,
      measuredThisMonth: false,
      immunizations: [],
      scheduleLabel: null,
    });
    expect(empty.text).toContain("Belum ada catatan timbang");
    expect(empty.text).toContain("belum ada catatan imunisasi");
    const thisMonth = buildMotherReply("CHECK_STATUS", {
      ...baseCtx,
      measuredThisMonth: true,
    });
    expect(thisMonth.text).toContain("Bulan ini sudah tercatat ditimbang");
  });
});
