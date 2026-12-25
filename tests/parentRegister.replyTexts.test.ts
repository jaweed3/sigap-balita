import { describe, expect, test } from "bun:test";
import {
  buildRegisterConfirmText,
  buildRegisterIncompleteText,
  buildRegisterInviteText,
  buildRegisterThanksText,
} from "@server/modules/messages/domain/parentBot";

describe("templte bot register", () => {
  test("undangan menyebut format & voice note", () => {
    const msg = buildRegisterInviteText({
      motherName: "Sari",
      posyanduName: "Melati",
    });
    expect(msg.templateCode).toBe("REGISTER_INVITE");
    expect(msg.text).toContain("Bu Sari");
    expect(msg.text).toContain("Nama ibu:");
    expect(msg.text).toContain("Jenis kelamin anak:");
    expect(msg.text).toContain("voice note");
  });

  test("klarifikasi membacakan data dan meminta jawaban ya/salah", () => {
    const msg = buildRegisterConfirmText({
      motherName: "Sari",
      childName: "Aisyah",
      dateOfBirth: "2025-01-15",
      sex: "P",
      rtRw: "RT 02/RW 05",
    });
    expect(msg.text).toContain("izin klarifikasi");
    expect(msg.text).toContain("Aisyah");
    expect(msg.text).toContain("2025-01-15");
    expect(msg.text).toContain("Jenis kelamin anak: Perempuan");
    expect(msg.text).toContain("*ya*");
  });

  test("data belum lengkap menyebut field yang kurang", () => {
    const msg = buildRegisterIncompleteText(["jenis kelamin anak", "RT/RW"]);
    expect(msg.templateCode).toBe("REGISTER_INCOMPLETE");
    expect(msg.text).toContain("jenis kelamin anak");
    expect(msg.text).toContain("belum lengkap");
  });

  test("terima kasih menyebut data masuk ke bidan", () => {
    expect(buildRegisterThanksText("Aisyah").text).toContain(
      "langsung masuk ke bidan",
    );
  });
});
