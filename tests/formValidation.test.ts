import { describe, expect, test } from "bun:test";
import {
  describedBy,
  firstErrorId,
  isDirtySnapshot,
  parseIntInRange,
  requiredErrors,
  snapshotOf,
} from "../src/client/lib/formValidation";

describe("parseIntInRange (UNIDA-505)", () => {
  test("kosong ditolak, bukan diam-diam jadi 0", () => {
    expect(parseIntInRange("", "Bobot", 0, 100)).toEqual({
      ok: false,
      error: "Bobot wajib diisi.",
    });
    expect(parseIntInRange("   ", "Ambang", 1, 6).ok).toBe(false);
  });

  test("0 sah hanya bila rentang mengizinkan", () => {
    expect(parseIntInRange("0", "Bobot", 0, 100)).toEqual({
      ok: true,
      value: 0,
    });
    expect(parseIntInRange("0", "Ambang", 1, 6).ok).toBe(false);
  });

  test("luar rentang dan bukan bilangan bulat ditolak per field", () => {
    expect(parseIntInRange("7", "Ambang", 1, 6)).toMatchObject({
      ok: false,
      error: expect.stringContaining("antara 1 dan 6"),
    });
    expect(parseIntInRange("101", "Bobot", 0, 100).ok).toBe(false);
    expect(parseIntInRange("-1", "Bobot", 0, 100).ok).toBe(false);
    expect(parseIntInRange("2.5", "Bobot", 0, 100)).toMatchObject({
      ok: false,
      error: expect.stringContaining("bilangan bulat"),
    });
    expect(parseIntInRange("abc", "Bobot", 0, 100).ok).toBe(false);
  });

  test("nilai sah di batas rentang diterima", () => {
    expect(parseIntInRange("1", "Ambang", 1, 6)).toEqual({
      ok: true,
      value: 1,
    });
    expect(parseIntInRange("6", "Ambang", 1, 6)).toEqual({
      ok: true,
      value: 6,
    });
    expect(parseIntInRange(" 28 ", "Tanggal", 1, 28)).toEqual({
      ok: true,
      value: 28,
    });
  });
});

describe("validasi form (UNIDA-504)", () => {
  test("requiredErrors hanya field kosong, pesan menyebut label", () => {
    const errors = requiredErrors([
      { id: "a", label: "Nama ibu", value: "Siti" },
      { id: "b", label: "Nama anak", value: "  " },
      { id: "c", label: "RT/RW", value: "" },
    ]);
    expect(errors).toEqual({
      b: "Nama anak wajib diisi.",
      c: "RT/RW wajib diisi.",
    });
  });

  test("firstErrorId mengikuti urutan tampil", () => {
    expect(firstErrorId({ c: "x", a: "y" }, ["a", "b", "c"])).toBe("a");
    expect(firstErrorId({}, ["a"])).toBeNull();
  });

  test("describedBy menggabungkan helper dan error", () => {
    expect(describedBy("f", undefined, false)).toBeUndefined();
    expect(describedBy("f", undefined, true)).toBe("f-helper");
    expect(describedBy("f", "salah", false)).toBe("f-error");
    expect(describedBy("f", "salah", true)).toBe("f-helper f-error");
  });

  test("dirty-check snapshot", () => {
    const saved = snapshotOf({ a: "1", w: { x: "2" } });
    expect(isDirtySnapshot(saved, { a: "1", w: { x: "2" } })).toBe(false);
    expect(isDirtySnapshot(saved, { a: "1", w: { x: "3" } })).toBe(true);
    expect(isDirtySnapshot(saved, { a: "", w: { x: "2" } })).toBe(true);
  });
});
