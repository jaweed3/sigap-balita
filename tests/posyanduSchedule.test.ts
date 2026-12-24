import { describe, expect, test } from "bun:test";
import {
  addDaysIso,
  isPosyanduDate,
  nextPosyanduDate,
  parseScheduleRule,
  posyanduDateInMonth,
  scheduleRuleLabel,
  validateScheduleRule,
} from "@shared/posyanduSchedule";
import {
  mergeScanConfigPatch,
  parseScanConfig,
  validateScanConfigPatch,
} from "@server/modules/settings/domain/bidanSettings";

describe("posyanduSchedule — kalkulasi tanggal", () => {
  test("tanggal tetap tiap bulan", () => {
    const rule = { kind: "day_of_month", day: 10 } as const;
    expect(posyanduDateInMonth(rule, 2026, 12)).toBe("2026-12-10");
    expect(isPosyanduDate(rule, "2026-12-10")).toBe(true);
    expect(isPosyanduDate(rule, "2026-12-11")).toBe(false);
    expect(nextPosyanduDate(rule, "2026-12-10")).toBe("2026-12-10");
    expect(nextPosyanduDate(rule, "2026-12-11")).toBe("2027-01-10");
    expect(scheduleRuleLabel(rule)).toContain("Tanggal 10");
  });

  test("Sabtu pertama & Senin kelima (null bila tidak ada)", () => {
    const sat1 = { kind: "nth_weekday", weekday: 6, nth: 1 } as const;
    // Desember 2026: 1 Des = Selasa, Sabtu pertama = 5 Des
    expect(posyanduDateInMonth(sat1, 2026, 12)).toBe("2026-12-05");
    expect(nextPosyanduDate(sat1, "2026-12-06")).toBe("2027-01-02");
    const mon5 = { kind: "nth_weekday", weekday: 1, nth: 5 } as const;
    // Februari 2026 tidak punya Senin kelima
    expect(posyanduDateInMonth(mon5, 2026, 2)).toBeNull();
    expect(scheduleRuleLabel(sat1)).toContain("Sabtu pertama");
  });

  test("addDaysIso menyeberang bulan/tahun", () => {
    expect(addDaysIso("2026-12-30", 2)).toBe("2027-01-01");
    expect(addDaysIso("2026-12-12", 0)).toBe("2026-12-12");
  });
});

describe("aturan jadwal — parse lenient & validasi ketat", () => {
  test("parseScanConfig membaca rule sah, membuang yang rusak", () => {
    expect(
      parseScanConfig({
        posyandu_schedule_rule: { kind: "day_of_month", day: 15 },
      }).posyanduScheduleRule,
    ).toEqual({ kind: "day_of_month", day: 15 });
    expect(
      parseScanConfig({ posyandu_schedule_rule: { kind: "xyz" } })
        .posyanduScheduleRule,
    ).toBeNull();
    expect(
      parseScheduleRule({ kind: "nth_weekday", weekday: 9, nth: 1 }),
    ).toBeNull();
  });

  test("patch rule divalidasi server", () => {
    expect(
      validateScanConfigPatch({
        posyandu_schedule_rule: { kind: "nth_weekday", weekday: 6, nth: 1 },
      }),
    ).toEqual({
      patch: {
        posyandu_schedule_rule: { kind: "nth_weekday", weekday: 6, nth: 1 },
      },
    });
    expect(validateScanConfigPatch({ posyandu_schedule_rule: null })).toEqual({
      patch: { posyandu_schedule_rule: null },
    });
    expect(
      validateScanConfigPatch({
        posyandu_schedule_rule: { kind: "day_of_month", day: 31 },
      }),
    ).toMatchObject({ error: expect.stringContaining("Tanggal") });
    expect(
      validateScanConfigPatch({
        posyandu_schedule_rule: { kind: "nth_weekday", weekday: 6, nth: 6 },
      }),
    ).toMatchObject({ error: expect.stringContaining("Urutan") });
    expect(
      validateScanConfigPatch({
        posyandu_schedule_rule: { kind: "day_of_month", day: 10, extra: 1 },
      }),
    ).toMatchObject({ error: expect.stringContaining("tidak dikenal") });
  });

  test("merge: null menghapus rule, rule lain tidak tersentuh", () => {
    const merged = mergeScanConfigPatch(
      {
        posyandu_schedule_rule: { kind: "day_of_month", day: 10 },
        antigens: [1],
      },
      { posyandu_schedule_rule: null },
    );
    expect(merged.posyandu_schedule_rule).toBeUndefined();
    expect(merged.antigens).toEqual([1]);
  });

  test("validateScheduleRule langsung", () => {
    expect(
      validateScheduleRule({ kind: "day_of_month", day: 0 }),
    ).toMatchObject({
      error: expect.stringContaining("1–28"),
    });
    expect(validateScheduleRule("sabtu")).toMatchObject({
      error: expect.stringContaining("tidak valid"),
    });
  });
});
