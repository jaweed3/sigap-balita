import { describe, expect, test } from "bun:test";
import {
  DEFAULT_SCAN_WEIGHTS,
  mergeScanConfigPatch,
  parseScanConfig,
  validateReminderTemplate,
  validateScanConfigPatch,
} from "@server/modules/settings/domain/bidanSettings";

describe("parseScanConfig", () => {
  test("JSON seed terbaca apa adanya", () => {
    const cfg = parseScanConfig(
      JSON.stringify({
        absent_months_trigger: 2,
        weekly_visit_capacity_per_kader: 4,
        posyandu_schedule: "Sabtu pertama",
        weights: { absentCurrent: 15 },
      }),
    );
    expect(cfg.absentMonthsTrigger).toBe(2);
    expect(cfg.weeklyVisitCapacityPerKader).toBe(4);
    expect(cfg.posyanduSchedule).toBe("Sabtu pertama");
    // Bobot yang tidak disebut jatuh ke bawaan, bukan nol.
    expect(cfg.weights.absentCurrent).toBe(15);
    expect(cfg.weights.absentStreak).toBe(DEFAULT_SCAN_WEIGHTS.absentStreak);
    expect(cfg.weights.immunizationDue).toBe(
      DEFAULT_SCAN_WEIGHTS.immunizationDue,
    );
  });

  test("raw rusak/kosong jatuh ke bawaan per field", () => {
    expect(parseScanConfig(null).weights).toEqual(DEFAULT_SCAN_WEIGHTS);
    expect(parseScanConfig("bukan json").absentMonthsTrigger).toBe(1);
    expect(
      parseScanConfig({ absent_months_trigger: "banyak" }).absentMonthsTrigger,
    ).toBe(1);
    expect(
      parseScanConfig({ posyandu_schedule: "  " }).posyanduSchedule,
    ).toBeNull();
  });
});

describe("validateScanConfigPatch", () => {
  test("patch sah diterima apa adanya", () => {
    const r = validateScanConfigPatch({
      absent_months_trigger: 3,
      weights: { weightNotUp: 40 },
    });
    expect(r).toEqual({
      patch: { absent_months_trigger: 3, weights: { weightNotUp: 40 } },
    });
  });

  test("nilai di luar rentang ditolak server", () => {
    expect(validateScanConfigPatch({ absent_months_trigger: 9 })).toMatchObject(
      { error: expect.stringContaining("Ambang absen") },
    );
    expect(
      validateScanConfigPatch({ weekly_visit_capacity_per_kader: 0 }),
    ).toMatchObject({ error: expect.stringContaining("Kapasitas") });
    expect(
      validateScanConfigPatch({ weights: { absentCurrent: 101 } }),
    ).toMatchObject({ error: expect.stringContaining("0–100") });
    expect(
      validateScanConfigPatch({ weights: { absentCurrent: 2.5 } }),
    ).toMatchObject({ error: expect.stringContaining("0–100") });
  });

  test("key tak dikenal & patch kosong ditolak", () => {
    expect(validateScanConfigPatch({ warna: "biru" })).toMatchObject({
      error: expect.stringContaining("tidak dikenal"),
    });
    expect(
      validateScanConfigPatch({ weights: { skorAjaib: 10 } }),
    ).toMatchObject({ error: expect.stringContaining("tidak dikenal") });
    expect(validateScanConfigPatch({})).toMatchObject({
      error: expect.stringContaining("Tidak ada"),
    });
  });

  test("bobot imunisasi jatuh tempo: 0–100 ketat, parse lama jatuh ke bawaan", () => {
    expect(
      validateScanConfigPatch({ weights: { immunizationDue: 40 } }),
    ).toEqual({ patch: { weights: { immunizationDue: 40 } } });
    expect(
      validateScanConfigPatch({ weights: { immunizationDue: 101 } }),
    ).toMatchObject({ error: expect.stringContaining("0–100") });
    expect(
      validateScanConfigPatch({ weights: { immunizationDue: -1 } }),
    ).toMatchObject({ error: expect.stringContaining("0–100") });
    expect(
      parseScanConfig({ weights: { immunizationDue: "banyak" } }).weights
        .immunizationDue,
    ).toBe(DEFAULT_SCAN_WEIGHTS.immunizationDue);
    expect(
      parseScanConfig({ weights: { immunizationDue: 40 } }).weights
        .immunizationDue,
    ).toBe(40);
  });

  test("bobot tinggi belum diukur: 0–100 ketat, parse lama jatuh ke bawaan", () => {
    expect(
      validateScanConfigPatch({ weights: { heightNotMeasured: 30 } }),
    ).toEqual({ patch: { weights: { heightNotMeasured: 30 } } });
    expect(
      validateScanConfigPatch({ weights: { heightNotMeasured: 101 } }),
    ).toMatchObject({ error: expect.stringContaining("0–100") });
    expect(
      validateScanConfigPatch({ weights: { heightNotMeasured: -1 } }),
    ).toMatchObject({ error: expect.stringContaining("0–100") });
    expect(
      parseScanConfig({ weights: { heightNotMeasured: "banyak" } }).weights
        .heightNotMeasured,
    ).toBe(DEFAULT_SCAN_WEIGHTS.heightNotMeasured);
    expect(
      parseScanConfig({ weights: { heightNotMeasured: 30 } }).weights
        .heightNotMeasured,
    ).toBe(30);
  });
});

describe("mergeScanConfigPatch", () => {
  test("bobot digabung per key; key lain (antigens) tidak disentuh", () => {
    const merged = mergeScanConfigPatch(
      { antigens: ["BCG"], weights: { absentCurrent: 20, ageUnder12: 10 } },
      { weights: { absentCurrent: 5 } },
    );
    expect(merged.antigens).toEqual(["BCG"]);
    expect(merged.weights).toEqual({ absentCurrent: 5, ageUnder12: 10 });
  });
});

describe("validateReminderTemplate", () => {
  test("template dengan kedua placeholder lolos (trim)", () => {
    expect(
      validateReminderTemplate(" Halo Bu {mother}, saya {kader}. "),
    ).toEqual({ text: "Halo Bu {mother}, saya {kader}." });
  });

  test("placeholder hilang / terlalu pendek ditolak", () => {
    expect(
      validateReminderTemplate("Halo Bu {mother}, apa kabar?"),
    ).toMatchObject({ error: expect.stringContaining("{kader}") });
    expect(validateReminderTemplate("pendek")).toMatchObject({
      error: expect.stringContaining("10–1000"),
    });
  });
});
