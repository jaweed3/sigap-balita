import { describe, expect, test } from "bun:test";
import {
  registerTemplateHeader,
  wideRegisterToTidy,
} from "@server/modules/shared/domain/registerWide";

const HEADER = [
  "child_alias",
  "child_name",
  "date_of_birth",
  "sex",
  "mother_name",
  "rt_rw",
  "bb_2026_10",
  "tb_2026_10",
  "ket_2026_10",
  "bb_2026_11",
  "bcg_status",
  "bcg_date",
  "opv1_status",
].join(",");

describe("wideRegisterToTidy", () => {
  test("memecah baris lebar menjadi anak + timbang per bulan + imunisasi", () => {
    const csv = [
      HEADER,
      "BAL-001,Aisyah,2025-04-04,P,Diah,RT 01/RW 05,10.2,76,bgm,10.4,GIVEN,2026-10-05,given",
    ].join("\n");
    const tidy = wideRegisterToTidy(csv);
    expect(tidy.childrenCsv).toContain("BAL-001");
    expect(tidy.childrenCsv).toContain("Aisyah");
    // Dua bulan terisi -> dua baris timbang; ket BGM bulan Oct terbawa.
    expect(tidy.measurementsCsv).toContain(
      "BAL-001,2026-10,2026-10-15,10.2,76,POSYANDU,BGM",
    );
    expect(tidy.measurementsCsv).toContain("BAL-001,2026-11,2026-11-15,10.4");
    // Status imunisasi dinormalisasi huruf besar; antigen dari slug kolom.
    expect(tidy.immunizationsCsv).toContain("BAL-001,BCG,GIVEN,2026-10-05");
    expect(tidy.immunizationsCsv).toContain("BAL-001,OPV1,GIVEN");
  });

  test("sel bulan kosong tidak menghasilkan baris timbang; baris kosong dilewati", () => {
    const csv = [
      HEADER,
      "BAL-001,Aisyah,2025-04-04,P,Diah,RT 01/RW 05,,,,",
      "",
    ].join("\n");
    const tidy = wideRegisterToTidy(csv);
    const measLines = tidy.measurementsCsv.trim().split("\n");
    expect(measLines).toHaveLength(1); // header saja
    expect(tidy.childrenCsv).toContain("BAL-001");
  });

  test("baris tanpa alias tidak mengekspansi timbang/imunisasi yatim", () => {
    const csv = [
      HEADER,
      ",Tanpa Nama,2025-01-01,L,Ibu,RT 01/RW 05,9.9,80,,9.9",
    ].join("\n");
    const tidy = wideRegisterToTidy(csv);
    // Baris anaknya tetap terkirim untuk divalidasi (alias kosong),
    // tetapi tidak ada baris timbang/imunisasi yatim bersamanya.
    expect(tidy.measurementsCsv.trim().split("\n")).toHaveLength(1);
    expect(tidy.immunizationsCsv.trim().split("\n")).toHaveLength(1);
  });

  test("header tanpa child_alias / tanpa kolom bb_ ditolak dengan pesan template", () => {
    expect(() => wideRegisterToTidy("nama,tgl\nAisyah,2025-01-01")).toThrow(
      /child_alias/,
    );
    expect(() =>
      wideRegisterToTidy("child_alias,child_name\nBAL-001,Aisyah"),
    ).toThrow(/bb_2026_01/);
  });

  test("header template mengikuti tahun berjalan untuk route unduhan dinamis", () => {
    const h = registerTemplateHeader(2027);
    expect(h).toContain("bb_2027_01");
    expect(h).toContain("bb_2027_12");
    expect(h).not.toContain("bb_2026_01");
  });

  test("header template memuat identitas + 12 bulan + pasangan antigen katalog", () => {
    const h = registerTemplateHeader(2026);
    expect(h[0]).toBe("child_alias");
    expect(h).toContain("bb_2026_01");
    expect(h).toContain("bb_2026_12");
    expect(h).toContain("ket_2026_06");
    expect(h).toContain("bcg_status");
    expect(h).toContain("dpt_hb_hib_booster_status");
    expect(h).toContain("mr2_date");
  });
});
