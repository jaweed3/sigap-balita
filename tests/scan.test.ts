import { describe, expect, test } from "bun:test";
import { computeSKDN, scanMissingServices } from "../src/server/domain/scan";
import type {
  ChildInput,
  ImmunizationInput,
  MeasurementInput,
} from "../src/shared/types";

const child = (id: string, dob: string): ChildInput => ({
  id,
  child_alias: id,
  date_of_birth: dob,
  sex: "P",
  rt_rw: "RT 01/RW 05",
  status: "ACTIVE",
});
const meas = (
  child_id: string,
  period: string,
  weight: number,
  marker: string | null = null,
): MeasurementInput => ({
  child_id,
  measured_date: `${period}-15`,
  period_label: period,
  weight_kg: weight,
  status_marker_from_source: marker,
});

describe("scanMissingServices", () => {
  test("menandai absen beruntun, berat tidak naik, imunisasi terlewat, dan penanda sumber", () => {
    const children = [
      child("A", "2023-01-08"),
      child("B", "2025-01-09"),
      child("C", "2025-05-12"),
      child("D", "2023-11-06"),
    ];
    const measurements: MeasurementInput[] = [
      meas("A", "2026-09", 9.5),
      meas("B", "2026-09", 12.0),
      meas("B", "2026-10", 12.0),
      meas("B", "2026-11", 11.9),
      meas("C", "2026-10", 10.2),
      meas("C", "2026-11", 10.4),
      meas("D", "2026-10", 12.6),
      meas("D", "2026-11", 12.7, "BGM"),
    ];
    const immunizations: ImmunizationInput[] = [
      {
        child_id: "C",
        antigen: "MR1",
        dose_status: "MISSED",
        due_date: "2026-02-12",
      },
    ];
    const flags = scanMissingServices({
      children,
      measurements,
      immunizations,
      period: "2026-11",
    });
    const byAlias = new Map(flags.map((f) => [f.child_alias, f]));
    expect(byAlias.get("A")?.codes).toContain("ABSENT_STREAK");
    expect(byAlias.get("B")?.codes).toContain("WEIGHT_NOT_UP");
    expect(byAlias.get("C")?.codes).toContain("IMMUNIZATION_MISSED");
    expect(byAlias.get("D")?.needs_midwife_review).toBe(true);
  });

  test("bayi dengan satu penimbangan tidak ditandai tidak naik", () => {
    const flags = scanMissingServices({
      children: [child("NEW", "2026-10-20")],
      measurements: [meas("NEW", "2026-11", 4.2)],
      immunizations: [],
      period: "2026-11",
    });
    expect(flags.some((f) => f.codes.includes("WEIGHT_NOT_UP"))).toBe(false);
  });
});

describe("computeSKDN", () => {
  test("menghitung S/K/D/N dan rasio dari data sintetis mini", () => {
    const r = computeSKDN({
      children: [{ has_kia_book: 1 }, { has_kia_book: 1 }, { has_kia_book: 0 }],
      measurements: [
        meas("A", "2026-10", 9.0),
        meas("A", "2026-11", 9.6),
        meas("B", "2026-11", 11.0),
      ],
      period: "2026-11",
    });
    expect(r).toMatchObject({ S: 3, K: 2, D: 2, N: 1 });
  });
});
