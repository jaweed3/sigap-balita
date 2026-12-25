import { describe, expect, test } from "bun:test";
import {
  confirmationAnswer,
  hasEnoughRegisterData,
  isCompleteNewRegisterDraft,
  missingNewRegisterFields,
  normalizeRtRw,
  parseRegisterData,
} from "@server/modules/messages/domain/parentRegister";

describe("parseRegisterData — kelengkapan draft pendaftaran", () => {
  test("kelengkapan pendaftaran baru: umur saja tidak cukup, wajib tanggal lahir + kelamin + RT", () => {
    const ageOnly = parseRegisterData(
      "Nama ibu: Rina\nAnak: Cinta\nUmur: 14 bulan\nJenis kelamin: Perempuan\nRT/RW: RT 01",
    );
    expect(hasEnoughRegisterData(ageOnly)).toBe(true); // cukup untuk alur klarifikasi umum
    expect(isCompleteNewRegisterDraft(ageOnly)).toBe(false); // tapi belum lengkap untuk record baru
    expect(missingNewRegisterFields(ageOnly)).toEqual(["dateOfBirth"]);

    const complete = parseRegisterData(
      "Nama ibu: Sari\nNama anak: Aisyah\nTanggal lahir anak: 2025-01-15\nJenis kelamin: Perempuan\nRT/RW: RT 02/RW 05",
    );
    expect(isCompleteNewRegisterDraft(complete)).toBe(true);
    expect(missingNewRegisterFields(complete)).toEqual([]);
  });

  test("umur teks diterima bila tanggal lahir tidak ada", () => {
    const d = parseRegisterData("Nama ibu: Rina\nAnak: Cinta\nUmur: 14 bulan");
    expect(d.ageText).toBe("14 bulan");
    expect(hasEnoughRegisterData(d)).toBe(true);
  });

  test("teks biasa tidak cukup untuk memicu alur data", () => {
    expect(
      hasEnoughRegisterData(
        parseRegisterData("halo bu, imunisasi anak saya kapan ya"),
      ),
    ).toBe(false);
    expect(hasEnoughRegisterData(parseRegisterData("nama saya Sari"))).toBe(
      false,
    );
    expect(hasEnoughRegisterData(parseRegisterData("1"))).toBe(false);
  });
});

describe("normalizeRtRw & confirmationAnswer", () => {
  test("rt/rw dinormalisasi dua digit", () => {
    expect(normalizeRtRw("RT1/RW5")).toBe("RT 01/RW 05");
    expect(normalizeRtRw("rt 12 rw 3")).toBe("RT 12/RW 03");
    expect(normalizeRtRw("bukan rt")).toBeNull();
  });

  test("ya/salah tegas dikenali, teks lain netral", () => {
    expect(confirmationAnswer("ya")).toBe("yes");
    expect(confirmationAnswer("Iya, benar.")).toBe("yes");
    expect(confirmationAnswer("1")).toBe("yes");
    expect(confirmationAnswer("2")).toBe("no");
    expect(confirmationAnswer("salah")).toBe("no");
    expect(confirmationAnswer("imunisasi")).toBeNull();
  });
});
