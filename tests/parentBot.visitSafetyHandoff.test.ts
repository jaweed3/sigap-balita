import { describe, expect, test } from "bun:test";
import {
  buildMotherReply,
  buildNotRegisteredReply,
  buildSelectChildReply,
} from "@server/modules/messages/domain/parentBot";
import { baseCtx } from "./helpers/parentBotContext";

describe("buildMotherReply — konfirmasi, tanda bahaya & handoff", () => {
  test("konfirmasi kunjungan menyebut ibu, anak, dan kader", () => {
    const r = buildMotherReply("VISIT_OK", baseCtx);
    expect(r.text).toContain("Bu Sari");
    expect(r.text).toContain("Aisyah");
    expect(r.text).toContain("Kader Sari");
  });

  test("tanda bahaya mengarahkan segera ke puskesmas/IGD dan bidan", () => {
    const r = buildMotherReply("DANGER_SIGN", baseCtx);
    expect(r.text).toContain("puskesmas atau IGD");
    expect(r.text).toContain("Bidan Ratna");
  });

  test("teks bebas diteruskan ke manusia, bukan dijawab karangan", () => {
    expect(buildMotherReply("UNKNOWN", baseCtx).text).toContain(
      "teruskan ke Bidan/Kader",
    );
    expect(
      buildSelectChildReply({
        motherName: "Sari",
        childNames: ["Aisyah", "Bima"],
      }).text,
    ).toContain("2. Bima");
    expect(buildNotRegisteredReply("Posyandu Melati").templateCode).toBe(
      "PARENT_REPLY_NOT_REGISTERED",
    );
  });
});
