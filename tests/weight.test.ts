import { describe, expect, test } from "bun:test";
import { parseWeightKg } from "../src/client/lib/weight";
import {
  humanizeCode,
  importErrorLabel,
  localTodayIso,
} from "../src/client/lib/format";

describe("field berat kader (UNIDA-518)", () => {
  test("koma desimal diterima, kosong boleh, mustahil ditolak", () => {
    expect(parseWeightKg("8,5")).toEqual({ kg: 8.5, error: "" });
    expect(parseWeightKg("")).toEqual({ kg: null, error: "" });
    expect(parseWeightKg("80").error).toContain("belum masuk akal");
    expect(parseWeightKg("abc").error).not.toBe("");
  });
});

describe("istilah & tanggal lokal (UNIDA-518)", () => {
  test("kode teknis jadi bahasa manusia", () => {
    expect(importErrorLabel("INVALID_WEIGHT")).toContain("Berat badan");
    expect(importErrorLabel("SOME_NEW_CODE")).toBe("Some new code");
    expect(humanizeCode("QUEUED_NOT_SENT")).toBe("Queued not sent");
  });
  test("hari ini mengikuti jam perangkat, bukan UTC", () => {
    // 00.30 WIB 24 Des = 17.30 UTC 23 Des; tanggal lokal tetap 24.
    const local = new Date(2026, 11, 24, 0, 30);
    expect(localTodayIso(local)).toBe("2026-12-24");
  });
});
