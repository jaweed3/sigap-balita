import { describe, expect, test } from "bun:test";
import {
  normalizeRtRw,
  parseRegisterData,
} from "@server/modules/messages/domain/parentRegister";

describe("validasi nilai tidak masuk akal", () => {
  test("RT/RW di luar rentang 1–99 ditolak", () => {
    expect(normalizeRtRw("RT 1000/RW 3000")).toBeNull();
    expect(normalizeRtRw("RT 0/RW 05")).toBeNull();
    expect(normalizeRtRw("RT 99/RW 99")).toBe("RT 99/RW 99");
  });

  test("nama tokoh publik & nama bertitel ditolak", () => {
    const d = parseRegisterData(
      "Nama ibu: Prabowo Subianto\nNama anak: Jenderal Nasution Jr\nTanggal lahir anak: 2024-01-01",
    );
    expect(d.motherName).toBeUndefined();
    expect(d.childName).toBeUndefined();
    // Nama serupa tapi orang biasa tetap lolos.
    const ok = parseRegisterData(
      "Nama ibu: Sri Wahyuni\nNama anak: Budi Santoso\nTanggal lahir anak: 2024-01-01",
    );
    expect(ok.motherName).toBe("Sri Wahyuni");
    expect(ok.childName).toBe("Budi Santoso");
  });

  test("tanggal lahir orang dewasa (1998) untuk register balita dibuang", () => {
    const d = parseRegisterData(
      "Nama ibu: Sari\nNama anak: Aisyah\nTanggal lahir anak: 1998-01-01",
    );
    expect(d.dateOfBirth).toBeUndefined();
    expect(d.childName).toBe("Aisyah");
  });

  test("umur mustahil dibuang", () => {
    const d = parseRegisterData("Nama ibu: Sari\nAnak: Aisyah\nUmur: 30 tahun");
    expect(d.ageText).toBeUndefined();
  });
});
