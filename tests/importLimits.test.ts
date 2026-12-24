import { describe, expect, test } from "bun:test";
import {
  parseImportCsv,
  IMPORT_MAX_ROWS,
} from "@server/modules/imports/domain/importNormalize/rows";

/** UNIDA-510: batas baris/kolom/sel CSV impor. */
describe("batas CSV impor (UNIDA-510)", () => {
  test("baris melebihi batas ditolak", () => {
    const csv = `child_alias\n${"BAL-001\n".repeat(IMPORT_MAX_ROWS + 1)}`;
    expect(() => parseImportCsv(csv, "children")).toThrow(
      /terlalu banyak baris/,
    );
  });

  test("kolom melebihi batas ditolak", () => {
    const header = Array.from({ length: 501 }, (_, i) => `kolom_${i}`).join(
      ",",
    );
    expect(() => parseImportCsv(`${header}\n1`, "children")).toThrow(
      /terlalu banyak kolom/,
    );
  });

  test("sel melebihi batas ditolak", () => {
    const csv = `child_alias,catatan\nBAL-001,${"x".repeat(5001)}`;
    expect(() => parseImportCsv(csv, "children")).toThrow(/terlalu panjang/);
  });

  test("CSV normal tetap lolos", () => {
    const rows = parseImportCsv("child_alias\nBAL-001", "children");
    expect(rows.length).toBe(1);
  });
});
