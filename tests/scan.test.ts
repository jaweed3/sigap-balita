import { describe, expect, test } from "bun:test";
import {
  computeSKDN,
  scanMissingServices,
} from "@server/modules/agent/domain/scan";
import type {
  ChildInput,
  ImmunizationInput,
  MeasurementInput,
} from "@shared/types";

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
  height: number | null = null,
): MeasurementInput => ({
  child_id,
  measured_date: `${period}-15`,
  period_label: period,
  weight_kg: weight,
  height_cm: height,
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

  test("bobot bidan mengubah skor prioritas anak yang sama", () => {
    const input = {
      children: [child("A", "2023-01-08")],
      measurements: [
        meas("A", "2026-09", 9.5),
        // Periode Sep–Nov harus ada di daftar periode agar streak A terhitung 2.
        meas("B", "2026-09", 8.0),
        meas("B", "2026-10", 8.1),
        meas("B", "2026-11", 8.2),
      ],
      immunizations: [] as ImmunizationInput[],
      period: "2026-11",
    };
    const bawaan = scanMissingServices(input).find(
      (f) => f.child_alias === "A",
    );
    const diatur = scanMissingServices({
      ...input,
      weights: {
        absentCurrent: 5,
        absentStreak: 5,
        weightNotUp: 25,
        immunizationMissed: 25,
        immunizationDue: 15,
        heightNotMeasured: 10,
        ageUnder12: 10,
      },
    }).find((f) => f.child_alias === "A");
    expect(bawaan?.priority_score).toBe(50); // 20 absen + 30 beruntun
    expect(diatur?.priority_score).toBe(10); // 5 + 5 dari pengaturan bidan
  });

  test("ambang absen 2 menahan flag anak yang baru absen sebulan", () => {
    const input = {
      children: [child("A", "2023-01-08"), child("B", "2025-01-09")],
      measurements: [
        meas("A", "2026-10", 9.5), // A absen hanya November
        meas("B", "2026-11", 11.0),
      ],
      immunizations: [] as ImmunizationInput[],
      period: "2026-11",
    };
    const bawaan = scanMissingServices(input);
    expect(bawaan.find((f) => f.child_alias === "A")?.codes).toContain(
      "ABSENT_CURRENT",
    );
    const diatur = scanMissingServices({
      ...input,
      absentMonthsTrigger: 2,
    });
    expect(diatur.find((f) => f.child_alias === "A")).toBeUndefined();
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

  test("imunisasi jatuh tempo ditandai terpisah dari yang terlewat", () => {
    const children = [
      child("A", "2025-01-08"),
      child("B", "2025-01-08"),
      child("C", "2025-01-08"),
    ];
    const immunizations: ImmunizationInput[] = [
      // Jatuh tempo menurut tanggal (sebelum akhir periode).
      {
        child_id: "A",
        antigen: "MR1",
        dose_status: "DUE",
        due_date: "2026-10-10",
      },
      // Belum jatuh tempo menurut tanggal dan status bukan DUE.
      {
        child_id: "A",
        antigen: "DPT1",
        dose_status: "SCHEDULED",
        due_date: "2026-12-10",
      },
      // Sudah diberikan: tidak boleh ditandai.
      {
        child_id: "A",
        antigen: "BCG",
        dose_status: "GIVEN",
        due_date: "2026-09-10",
      },
      // MISSED tetap hanya IMMUNIZATION_MISSED, tidak dihitung ganda.
      {
        child_id: "B",
        antigen: "Polio1",
        dose_status: "MISSED",
        due_date: "2026-09-01",
      },
      // Tanggal di akhir bulan periode tetap dihitung jatuh tempo.
      {
        child_id: "C",
        antigen: "HepB",
        dose_status: "SCHEDULED",
        due_date: "2026-11-30",
      },
    ];
    const flags = scanMissingServices({
      children,
      measurements: [],
      immunizations,
      period: "2026-11",
    });
    const byAlias = new Map(flags.map((f) => [f.child_alias, f]));
    const a = byAlias.get("A");
    expect(a?.codes).toContain("IMMUNIZATION_DUE");
    expect(a?.codes).not.toContain("IMMUNIZATION_MISSED");
    expect(
      a?.reasons.some((r) => r.includes("MR1") && r.includes("jatuh tempo")),
    ).toBe(true);
    expect(a?.reasons.some((r) => r.includes("DPT1"))).toBe(false);
    expect(a?.reasons.some((r) => r.includes("BCG"))).toBe(false);
    const b = byAlias.get("B");
    expect(b?.codes).toContain("IMMUNIZATION_MISSED");
    expect(b?.codes).not.toContain("IMMUNIZATION_DUE");
    expect(byAlias.get("C")?.codes).toContain("IMMUNIZATION_DUE");
  });

  test("status DUE tanpa tanggal tetap dihitung jatuh tempo", () => {
    const flags = scanMissingServices({
      children: [child("A", "2025-01-08")],
      measurements: [],
      immunizations: [
        {
          child_id: "A",
          antigen: "Campak",
          dose_status: "DUE",
          due_date: null,
        },
      ],
      period: "2026-11",
    });
    expect(flags.find((f) => f.child_alias === "A")?.codes).toContain(
      "IMMUNIZATION_DUE",
    );
  });

  test("bobot immunizationDue dari pengaturan bidan mengubah skor", () => {
    const input = {
      children: [child("A", "2025-01-08")],
      measurements: [] as MeasurementInput[],
      immunizations: [
        {
          child_id: "A",
          antigen: "MR1",
          dose_status: "DUE",
          due_date: "2026-10-10",
        },
      ] as ImmunizationInput[],
      period: "2026-11",
    };
    const bawaan = scanMissingServices(input).find(
      (f) => f.child_alias === "A",
    );
    const diatur = scanMissingServices({
      ...input,
      weights: {
        absentCurrent: 20,
        absentStreak: 30,
        weightNotUp: 25,
        immunizationMissed: 25,
        immunizationDue: 40,
        heightNotMeasured: 10,
        ageUnder12: 10,
      },
    }).find((f) => f.child_alias === "A");
    expect(bawaan?.priority_score).toBe(35); // 20 absen + 15 jatuh tempo
    expect(diatur?.priority_score).toBe(60); // 20 absen + 40 jatuh tempo
  });

  test("tinggi belum diukur hanya ditandai bila sumber pernah mencatat tinggi", () => {
    const flags = scanMissingServices({
      children: [child("A", "2023-01-08"), child("B", "2023-01-08")],
      measurements: [
        // A: sumber mencatat tinggi bulan lalu, bulan ini ditimbang tanpa tinggi.
        meas("A", "2026-10", 12.0, null, 88.5),
        meas("A", "2026-11", 12.1),
        // B: sumber tidak pernah membawa tinggi — jangan menagih terus-menerus.
        meas("B", "2026-10", 11.0),
        meas("B", "2026-11", 11.1),
      ],
      immunizations: [],
      period: "2026-11",
    });
    const byAlias = new Map(flags.map((f) => [f.child_alias, f]));
    expect(byAlias.get("A")?.codes).toContain("HEIGHT_NOT_MEASURED");
    expect(
      byAlias.get("A")?.reasons.some((r) => r.includes("Tinggi badan belum")),
    ).toBe(true);
    expect(byAlias.get("B")?.codes ?? []).not.toContain("HEIGHT_NOT_MEASURED");
  });

  test("tinggi yang tercatat di periode berjalan tidak ditandai", () => {
    const flags = scanMissingServices({
      children: [child("A", "2023-01-08")],
      measurements: [
        meas("A", "2026-10", 12.0, null, 88.5),
        meas("A", "2026-11", 12.1, null, 89.2),
      ],
      immunizations: [],
      period: "2026-11",
    });
    expect(flags.find((f) => f.child_alias === "A")?.codes ?? []).not.toContain(
      "HEIGHT_NOT_MEASURED",
    );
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
    // D/S = 2/3, D/K = 2/2, N/D = 1/2 (persen, 1 desimal)
    expect(r).toMatchObject({ dPerS: 66.7, dPerK: 100, nPerD: 50 });
  });
});
