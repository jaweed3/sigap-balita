import { describe, expect, test } from "bun:test";
import {
  DEFAULT_ANTIGENS,
  matchCatalogAntigen,
  normalizeAntigenList,
  resolveAntigenCatalog,
} from "../src/shared/vaccineCatalog";
import {
  normalizeBloodType,
  sanitizeOptionalHealthText,
} from "../src/shared/healthProfile";

describe("katalog antigen", () => {
  test("daftar bawaan mengikuti antigen register yang ada", () => {
    expect(DEFAULT_ANTIGENS).toContain("HB0");
    expect(DEFAULT_ANTIGENS).toContain("DPT-HB-Hib Booster");
    expect(DEFAULT_ANTIGENS.length).toBeGreaterThanOrEqual(20);
  });

  test("normalisasi: trim, dedupe case-insensitive, urutan pertama menang", () => {
    expect(normalizeAntigenList([" BCg ", "bcg", "MR  1"])).toEqual([
      "BCg",
      "MR 1",
    ]);
  });

  test("entri invalid / daftar kosong / bukan array → null", () => {
    expect(normalizeAntigenList([])).toBeNull();
    expect(normalizeAntigenList("BCG")).toBeNull();
    expect(normalizeAntigenList(["BCG", "x"])).toBeNull();
    expect(normalizeAntigenList(["BCG", 42])).toBeNull();
    expect(normalizeAntigenList(Array(41).fill("BCG"))).toBeNull();
  });

  test("resolusi katalog: kustom valid dipakai, sisanya jatuh ke bawaan", () => {
    expect(
      resolveAntigenCatalog(JSON.stringify({ antigens: ["BCG", "MR1"] })),
    ).toEqual(["BCG", "MR1"]);
    expect(resolveAntigenCatalog(JSON.stringify({ antigens: ["x"] }))).toEqual([
      ...DEFAULT_ANTIGENS,
    ]);
    expect(resolveAntigenCatalog("{}")).toEqual([...DEFAULT_ANTIGENS]);
    expect(resolveAntigenCatalog("bukan json")).toEqual([...DEFAULT_ANTIGENS]);
    expect(resolveAntigenCatalog(null)).toEqual([...DEFAULT_ANTIGENS]);
  });

  test("matchCatalogAntigen case-insensitive, di luar katalog → null", () => {
    expect(matchCatalogAntigen(DEFAULT_ANTIGENS, " bcg ")).toBe("BCG");
    expect(matchCatalogAntigen(DEFAULT_ANTIGENS, "Vaksin Aneh")).toBeNull();
    expect(matchCatalogAntigen(DEFAULT_ANTIGENS, "")).toBeNull();
  });
});

describe("field kesehatan opsional", () => {
  test("normalizeBloodType hanya A/B/AB/O", () => {
    expect(normalizeBloodType("ab")).toBe("AB");
    expect(normalizeBloodType(" o ")).toBe("O");
    expect(normalizeBloodType("C")).toBeNull();
    expect(normalizeBloodType("")).toBeNull();
    expect(normalizeBloodType(null)).toBeNull();
  });

  test("teks kosong → null (belum tercatat), spasi dirapikan & dipotong", () => {
    expect(sanitizeOptionalHealthText("  ")).toBeNull();
    expect(sanitizeOptionalHealthText(" asma  ringan ")).toBe("asma ringan");
    expect(sanitizeOptionalHealthText("x".repeat(250))?.length).toBe(200);
    expect(sanitizeOptionalHealthText(undefined)).toBeNull();
  });
});
