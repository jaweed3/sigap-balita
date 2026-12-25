import { describe, expect, test } from "bun:test";
import {
  hasEnoughRegisterData,
  parseIndonesianDate,
  parseRegisterData,
} from "@server/modules/messages/domain/parentRegister";

describe("parseIndonesianDate", () => {
  test("format iso, strip, dan nama bulan Indonesia", () => {
    expect(parseIndonesianDate("2025-03-12")).toBe("2025-03-12");
    expect(parseIndonesianDate("12-03-2025")).toBe("2025-03-12");
    expect(parseIndonesianDate("12 Maret 2025")).toBe("2025-03-12");
    expect(parseIndonesianDate("3 januari 2024")).toBe("2024-01-03");
  });

  test("tanggal tidak valid ditolak", () => {
    expect(parseIndonesianDate("31-02-2025")).toBeNull();
    expect(parseIndonesianDate("kemarin")).toBeNull();
  });
});

describe("parseRegisterData — bentuk ketikan & voice note", () => {
  test("format berlabel lengkap (ketikan ibu)", () => {
    const d = parseRegisterData(
      "Nama ibu: Sari Wulandari\nNama anak: Aisyah Putri\nTanggal lahir anak: 2025-01-15\nRT/RW: RT 02/RW 05",
    );
    expect(d.motherName).toBe("Sari Wulandari");
    expect(d.childName).toBe("Aisyah Putri");
    expect(d.dateOfBirth).toBe("2025-01-15");
    expect(d.rtRw).toBe("RT 02/RW 05");
    expect(hasEnoughRegisterData(d)).toBe(true);
  });

  test("bentuk bebas voice note: nama saya / anak saya / lahir 12 Maret 2025", () => {
    const d = parseRegisterData(
      "nama saya Dewi Anggraini anak saya Bima lahir 12 Maret 2025 rt 1 rw 5",
    );
    expect(d.motherName).toBe("Dewi Anggraini");
    expect(d.childName).toBe("Bima");
    expect(d.dateOfBirth).toBe("2025-03-12");
    expect(d.rtRw).toBe("RT 01/RW 05");
  });

  test("transkrip voice note alami: 'Nama ibu, Ibu Diah. Terus nama anaknya itu … Lahir …, RW1, RT1'", () => {
    const d = parseRegisterData(
      "Nama ibu, Ibu Diah. Terus nama anaknya itu Aisyah Savitri. Lahir 22 September 2024, RW1, RT1.",
    );
    expect(d.motherName).toBe("Diah");
    expect(d.childName).toBe("Aisyah Savitri");
    expect(d.dateOfBirth).toBe("2024-09-22");
    expect(d.rtRw).toBe("RT 01/RW 01");
    expect(hasEnoughRegisterData(d)).toBe(true);
  });

  test("transkrip VN user: 'Nama ibunya Ibu Savitri, anaknya Maimunah, lahirnya 1 Maret 2025, RT2 RW100.'", () => {
    const d = parseRegisterData(
      "Nama ibunya Ibu Savitri, anaknya Maimunah, lahirnya 1 Maret 2025, RT2 RW100.",
    );
    expect(d.motherName).toBe("Savitri");
    expect(d.childName).toBe("Maimunah");
    expect(d.dateOfBirth).toBe("2025-03-01");
    expect(d.rtRw).toBe("RT 02"); // RW100 (>99) dibuang, RT tetap dipakai
  });

  test("jenis kelamin berlabel & bebas terurai ke L/P", () => {
    const labeled = parseRegisterData(
      "Nama ibu: Sari Wulandari\nNama anak: Aisyah Putri\nTanggal lahir anak: 2025-01-15\nJenis kelamin anak: Perempuan\nRT/RW: RT 02/RW 05",
    );
    expect(labeled.sex).toBe("P");
    expect(labeled.childName).toBe("Aisyah Putri");

    const free = parseRegisterData(
      "nama saya Dewi Anggraini anak saya Bima, laki-laki, lahir 12 Maret 2025 rt 1 rw 5",
    );
    expect(free.sex).toBe("L");
    expect(free.childName).toBe("Bima");

    // Tanpa koma setelah nama anak, "laki-laki" tidak boleh ikut tertangkap jadi nama.
    const noComma = parseRegisterData(
      "nama saya Dewi Anggraini anak saya Bima laki-laki lahir 12 Maret 2025 rt 1 rw 5",
    );
    expect(noComma.sex).toBe("L");
    expect(noComma.childName).toBe("Bima");

    const code = parseRegisterData("Nama ibu: Rina\nAnak: Cinta\nKelamin: P");
    expect(code.sex).toBe("P");
  });
});
