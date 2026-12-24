import { describe, expect, test } from "bun:test";
import { buildMotherReply } from "@server/modules/messages/domain/parentBot";
import { baseCtx } from "./helpers/parentBotContext";

describe("buildMotherReply — imunisasi", () => {
  test("imunisasi: due & missed ditampilkan, given dihitung", () => {
    const r = buildMotherReply("CHECK_IMMUNIZATION", baseCtx);
    expect(r.text).toContain("1 sudah diberikan");
    expect(r.text).toContain("DPT-HB-Hib 2");
    expect(r.text).toContain("2026-12-03");
    expect(r.text).toContain("Terlewat: Campak");
  });

  test("imunisasi lengkap & berat tanpa data ditangani", () => {
    const full = buildMotherReply("CHECK_IMMUNIZATION", {
      ...baseCtx,
      immunizations: [{ antigen: "BCG", dose_status: "GIVEN", due_date: null }],
    });
    expect(full.text).toContain("Tidak ada imunisasi yang tertunda");
    const noWeight = buildMotherReply("CHECK_WEIGHT", {
      ...baseCtx,
      latestWeightKg: null,
      latestMeasuredDate: null,
    });
    expect(noWeight.text).toContain("Belum ada catatan timbang");
  });
});
