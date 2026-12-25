import { describe, expect, test } from "bun:test";
import {
  pageTitleFor,
  topPriorityIds,
} from "@client/features/bidan/shared/selectors";

const task = (id: string, status: string, priority_score: number) => ({
  id,
  status,
  priority_score,
});

describe("topPriorityIds", () => {
  test("3 tugas Menunggu dengan skor tertinggi, abaikan urutan input & status lain", () => {
    const ids = topPriorityIds([
      task("a", "PENDING_MIDWIFE_APPROVAL", 30),
      task("b", "APPROVED", 99),
      task("c", "PENDING_MIDWIFE_APPROVAL", 90),
      task("d", "PENDING_MIDWIFE_APPROVAL", 60),
      task("e", "PENDING_MIDWIFE_APPROVAL", 10),
      task("f", "COMPLETED", 95),
    ]);
    expect([...ids].sort()).toEqual(["a", "c", "d"]);
  });

  test("count kustom & daftar tanpa pending", () => {
    const list = [
      task("a", "PENDING_MIDWIFE_APPROVAL", 5),
      task("b", "PENDING_MIDWIFE_APPROVAL", 9),
    ];
    expect([...topPriorityIds(list, 1)]).toEqual(["b"]);
    expect(topPriorityIds([task("x", "APPROVED", 9)]).size).toBe(0);
    expect(topPriorityIds([]).size).toBe(0);
  });
});

describe("pageTitleFor", () => {
  test("tab kunjungan berjudul Data Anak Perlu Kunjungan (periode tampil terpisah di header)", () => {
    expect(pageTitleFor("visits", "2026-11")).toBe("Data Anak Perlu Kunjungan");
    expect(pageTitleFor("visits")).toBe("Data Anak Perlu Kunjungan");
  });

  test("tab lain tidak terpengaruh periode", () => {
    expect(pageTitleFor("agent", "Desember 2026")).toBe("Pindaian Agen");
    expect(pageTitleFor("import")).toBe("Impor Data");
    expect(pageTitleFor("import-validation")).toBe("Validasi Impor");
    expect(pageTitleFor("ibu")).toBe("Data Ibu & Balita");
  });
});
