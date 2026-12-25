import { describe, expect, test } from "bun:test";
import {
  classifyParentReply,
  isParentPullIntent,
  pullWindowSince,
} from "@server/modules/messages/domain/parentReply";
import { buildPullLimitReply } from "@server/modules/messages/domain/parentBot";

describe("classifyParentReply — intent bot ibu", () => {
  test("tanda bahaya selalu menang atas pertanyaan terjadwal", () => {
    expect(
      classifyParentReply("Bu anak saya demam tinggi dan beratnya turun")
        .intent,
    ).toBe("DANGER_SIGN");
  });

  test("pertanyaan jadwal posyandu bukan minta jadwal ulang", () => {
    const r = classifyParentReply("posyandu besok jam berapa ya?");
    expect(r.intent).toBe("CHECK_SCHEDULE");
    expect(r.replyCode).toBe("TANYA_JADWAL");
  });

  test("tanya status/“normal” dikenali, bahaya & imunisasi tetap menang", () => {
    const r = classifyParentReply("berat anak saya normal nggak bu?");
    expect(r.intent).toBe("CHECK_STATUS");
    expect(r.replyCode).toBe("TANYA_STATUS");
    expect(
      classifyParentReply("anak saya normal kan bu, dia sesak napas").intent,
    ).toBe("DANGER_SIGN");
    expect(
      classifyParentReply("status imunisasi anak saya apa bu?").intent,
    ).toBe("CHECK_IMMUNIZATION");
    expect(classifyParentReply("status anak saya bagaimana bu?").intent).toBe(
      "CHECK_STATUS",
    );
  });

  test("tanya imunisasi & berat dikenali", () => {
    expect(
      classifyParentReply("imunisasi anak saya apa saja yang belum?").intent,
    ).toBe("CHECK_IMMUNIZATION");
    expect(classifyParentReply("berat anak saya berapa sekarang?").intent).toBe(
      "CHECK_WEIGHT",
    );
  });

  test("jadwal ulang, sapaan, dan menu tetap dikenali", () => {
    expect(classifyParentReply("besok tidak bisa, sedang kerja").intent).toBe(
      "RESCHEDULE",
    );
    expect(classifyParentReply("halo bu").intent).toBe("GREETING");
    expect(classifyParentReply("bantuan").intent).toBe("HELP");
    expect(classifyParentReply("terima kasih ya").intent).toBe("UNKNOWN");
  });
});

describe("limit tanya data bot", () => {
  test("hanya intent pull yang kena limit; bahaya/operasional bypass", () => {
    expect(isParentPullIntent("CHECK_STATUS")).toBe(true);
    expect(isParentPullIntent("CHECK_WEIGHT")).toBe(true);
    expect(isParentPullIntent("CHECK_IMMUNIZATION")).toBe(true);
    expect(isParentPullIntent("CHECK_SCHEDULE")).toBe(true);
    expect(isParentPullIntent("DANGER_SIGN")).toBe(false);
    expect(isParentPullIntent("VISIT_OK")).toBe(false);
    expect(isParentPullIntent("UNKNOWN")).toBe(false);
  });

  test("jendela rolling 24 jam & teks stop sekali", () => {
    expect(pullWindowSince("2026-12-12T10:00:00.000Z")).toBe(
      "2026-12-11T10:00:00.000Z",
    );
    const msg = buildPullLimitReply({ motherName: "Ida" });
    expect(msg.templateCode).toBe("PARENT_REPLY_LIMIT");
    expect(msg.text).toContain("Bu Ida");
    expect(msg.text).toContain("3 pertanyaan data / 24 jam");
    expect(msg.text).toContain("puskesmas/IGD");
  });
});
