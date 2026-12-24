import { describe, expect, test } from "bun:test";
import {
  isValidIsoDate,
  isValidPeriodLabel,
  validateChildImportRow,
  validateImmunizationImportRow,
  validateMeasurementImportRow,
} from "@server/modules/imports/domain/importValidation";

const TODAY = "2026-12-11";

describe("isValidIsoDate / isValidPeriodLabel", () => {
  test("menolak tanggal mustahil dan format liar", () => {
    expect(isValidIsoDate("2026-02-29")).toBe(false); // 2026 bukan tahun kabisat
    expect(isValidIsoDate("2024-02-29")).toBe(true);
    expect(isValidIsoDate("2026-13-01")).toBe(false);
    expect(isValidIsoDate("15/06/2026")).toBe(false);
    expect(isValidIsoDate("2026-6-5")).toBe(false);
    expect(isValidPeriodLabel("2026-12")).toBe(true);
    expect(isValidPeriodLabel("2026-13")).toBe(false);
    expect(isValidPeriodLabel("2026-1")).toBe(false);
  });
});

describe("validateChildImportRow", () => {
  const base = {
    child_alias: "BAL-001",
    date_of_birth: "2025-04-04",
    sex: "P",
  };

  test("baris sehat lolos", () => {
    expect(validateChildImportRow(base, TODAY)).toBeNull();
  });

  test("alias kosong / sex salah ditolak", () => {
    expect(
      validateChildImportRow({ ...base, child_alias: " " }, TODAY)?.code,
    ).toBe("INVALID_CHILD");
    expect(validateChildImportRow({ ...base, sex: "X" }, TODAY)?.code).toBe(
      "INVALID_CHILD",
    );
  });

  test("tanggal lahir mustahil & masa depan ditolak", () => {
    expect(
      validateChildImportRow({ ...base, date_of_birth: "2025-02-31" }, TODAY)
        ?.code,
    ).toBe("INVALID_DATE");
    expect(
      validateChildImportRow({ ...base, date_of_birth: "2027-01-01" }, TODAY)
        ?.code,
    ).toBe("INVALID_DATE");
  });

  test("berat lahir mustahil ditolak, kosong dibolehkan", () => {
    expect(
      validateChildImportRow({ ...base, birth_weight_kg: "99" }, TODAY)?.code,
    ).toBe("INVALID_BIRTH_WEIGHT");
    expect(
      validateChildImportRow({ ...base, birth_weight_kg: "abc" }, TODAY)?.code,
    ).toBe("INVALID_BIRTH_WEIGHT");
    expect(
      validateChildImportRow({ ...base, birth_weight_kg: "" }, TODAY),
    ).toBeNull();
  });
});

describe("validateMeasurementImportRow", () => {
  const base = {
    measured_date: "2026-11-15",
    period: "2026-11",
    weight_kg: "10.5",
    height_cm: "78",
  };

  test("baris sehat lolos", () => {
    expect(validateMeasurementImportRow(base)).toBeNull();
  });

  test("angka mustahil per baris ditolak tanpa menggagalkan file", () => {
    expect(
      validateMeasurementImportRow({ ...base, weight_kg: "-2" })?.code,
    ).toBe("INVALID_WEIGHT");
    expect(
      validateMeasurementImportRow({ ...base, weight_kg: "999" })?.code,
    ).toBe("INVALID_WEIGHT");
    expect(
      validateMeasurementImportRow({ ...base, height_cm: "5" })?.code,
    ).toBe("INVALID_HEIGHT");
    expect(
      validateMeasurementImportRow({ ...base, measured_date: "2026-11-31" })
        ?.code,
    ).toBe("INVALID_DATE");
    expect(
      validateMeasurementImportRow({ ...base, period: "Nov 2026" })?.code,
    ).toBe("INVALID_PERIOD");
  });
});

describe("validateImmunizationImportRow", () => {
  test("antigen/status/tanggal buruk ditolak", () => {
    expect(
      validateImmunizationImportRow({
        antigen: "",
        dose_status: "GIVEN",
      })?.code,
    ).toBe("INVALID_ANTIGEN");
    expect(
      validateImmunizationImportRow({
        antigen: "BCG",
        dose_status: "DONE",
      })?.code,
    ).toBe("INVALID_STATUS");
    expect(
      validateImmunizationImportRow({
        antigen: "BCG",
        dose_status: "GIVEN",
        date_given: "2026-02-30",
      })?.code,
    ).toBe("INVALID_DATE");
    expect(
      validateImmunizationImportRow({
        antigen: "BCG",
        dose_status: "GIVEN",
        date_given: "2026-03-01",
        due_date: "2026-02-01",
      }),
    ).toBeNull();
  });
});

import { evaluateImportThreshold } from "@server/modules/imports/domain/importValidation";

describe("evaluateImportThreshold", () => {
  const files = (o: {
    children?: [number, number];
    measurements?: [number, number];
    immunizations?: [number, number];
  }) => [
    {
      file: "children.csv",
      accepted: o.children?.[0] ?? 0,
      rejected: o.children?.[1] ?? 0,
    },
    {
      file: "measurements.csv",
      accepted: o.measurements?.[0] ?? 0,
      rejected: o.measurements?.[1] ?? 0,
    },
    {
      file: "immunizations.csv",
      accepted: o.immunizations?.[0] ?? 0,
      rejected: o.immunizations?.[1] ?? 0,
    },
  ];

  test("kotoran data kecil lolos (di bawah 10% total dan 20% per file)", () => {
    const r = evaluateImportThreshold(
      files({
        children: [48, 2],
        measurements: [200, 3],
        immunizations: [100, 1],
      }),
    );
    expect(r.blocked).toBe(false);
    expect(r.reason).toBeNull();
  });

  test("tepat di ambang 10% total masih lolos (blokir hanya bila MELEBIHI)", () => {
    const r = evaluateImportThreshold(
      files({
        children: [45, 5],
        measurements: [45, 5],
        immunizations: [0, 0],
      }),
    );
    expect(r.blocked).toBe(false);
  });

  test("total ditolak >10% memblokir dengan alasan revisi", () => {
    const r = evaluateImportThreshold(
      files({
        children: [40, 10],
        measurements: [50, 5],
        immunizations: [0, 0],
      }),
    );
    expect(r.blocked).toBe(true);
    expect(r.reason).toContain("10%");
  });

  test("satu file >20% ditolak walau total kecil", () => {
    const r = evaluateImportThreshold(
      files({
        children: [48, 0],
        measurements: [70, 30],
        immunizations: [100, 0],
      }),
    );
    expect(r.blocked).toBe(true);
    expect(r.reason).toContain("measurements.csv");
    expect(r.reason).toContain("20%");
  });

  test("duplikat di luar threshold: impor ulang identik tidak terblokir", () => {
    const withDup = (
      children: [number, number, number],
      measurements: [number, number, number],
      immunizations: [number, number, number],
    ) => [
      {
        file: "children.csv",
        accepted: children[0],
        rejected: children[1],
        duplicates: children[2],
      },
      {
        file: "measurements.csv",
        accepted: measurements[0],
        rejected: measurements[1],
        duplicates: measurements[2],
      },
      {
        file: "immunizations.csv",
        accepted: immunizations[0],
        rejected: immunizations[1],
        duplicates: immunizations[2],
      },
    ];
    // Semua duplikat (file sama diunggah ulang): tidak ada yang salah.
    expect(
      evaluateImportThreshold(withDup([0, 0, 48], [0, 0, 200], [0, 0, 100]))
        .blocked,
    ).toBe(false);
    // Duplikat tidak mengencerkan rasio penolakan baris baru.
    expect(
      evaluateImportThreshold(withDup([40, 10, 1000], [50, 5, 0], [0, 0, 0]))
        .blocked,
    ).toBe(true);
    // Tetap terblokir bila benar-benar tidak ada baris apa pun.
    expect(
      evaluateImportThreshold(withDup([0, 0, 0], [0, 0, 0], [0, 0, 0])).blocked,
    ).toBe(true);
  });

  test("tidak ada anak diterima / tidak ada baris sama sekali terblokir", () => {
    expect(
      evaluateImportThreshold(
        files({
          children: [0, 5],
          measurements: [0, 0],
          immunizations: [0, 0],
        }),
      ).blocked,
    ).toBe(true);
    expect(evaluateImportThreshold(files({})).blocked).toBe(true);
  });
});
