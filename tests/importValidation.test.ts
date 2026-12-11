import { describe, expect, test } from "bun:test";
import {
  isValidIsoDate,
  isValidPeriodLabel,
  validateChildImportRow,
  validateImmunizationImportRow,
  validateMeasurementImportRow,
} from "../src/server/domain/importValidation";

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
