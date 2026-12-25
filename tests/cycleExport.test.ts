import { describe, expect, test } from "bun:test";
import {
  buildCycleExportCsv,
  csvEscape,
  csvFormulaSafe,
  cycleExportFilename,
  exportReasonCodes,
  type CycleExportSourceRow,
} from "@server/modules/cycles/domain/cycleExport";

const row = (
  over: Partial<CycleExportSourceRow> = {},
): CycleExportSourceRow => ({
  child_alias: "BAL-001",
  rt_rw: "RT 01/RW 05",
  dasawisma: "Melati 1",
  kader_label: "Kader Sari (sintetis)",
  reason_flags: JSON.stringify([
    { code: "ABSENT_CURRENT", detail: "Tidak tercatat ditimbang pada 2026-11" },
    { code: "WEIGHT_NOT_UP", detail: "Berat tidak naik" },
  ]),
  priority_score: 45,
  task_status: "COMPLETED",
  outcome_code: "VISITED_BRING_CHILD",
  outcome_at: "2026-11-08T02:00:00.000Z",
  referral_status: null,
  referral_reason: null,
  ...over,
});

describe("buildCycleExportCsv", () => {
  test("siklus kosong menghasilkan header saja", () => {
    const csv = buildCycleExportCsv([]);
    expect(csv.endsWith("\n")).toBe(true);
    expect(csv.trim().split("\n")).toHaveLength(1);
    expect(csv).toContain("child_alias,rt_rw,dasawisma,kader,reason_codes");
  });

  test("kolom ekspor tidak memuat NIK/nomor telepon/nama ibu", () => {
    const header = buildCycleExportCsv([]).split("\n")[0].toLowerCase();
    for (const forbidden of ["nik", "phone", "mother", "telepon"]) {
      expect(header).not.toContain(forbidden);
    }
  });

  test("baris lengkap: alasan jadi kode terpisah titik koma, nilai kosong kosong", () => {
    const csv = buildCycleExportCsv([row()]);
    const lines = csv.trim().split("\n");
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain("BAL-001");
    expect(lines[1]).toContain("ABSENT_CURRENT; WEIGHT_NOT_UP");
    expect(lines[1]).toContain(",45,COMPLETED,VISITED_BRING_CHILD,");
    // referral kosong di akhir baris
    expect(lines[1].endsWith(",,")).toBe(true);
  });

  test("sel dengan koma/kutip/baris baru di-escape RFC4180", () => {
    const csv = buildCycleExportCsv([
      row({
        referral_status: "SENT",
        referral_reason: 'demam, lemas "berat"\nsegera',
      }),
    ]);
    expect(csv).toContain('"demam, lemas ""berat""\nsegera"');
    expect(csvEscape("biasa")).toBe("biasa");
    expect(csvEscape(null)).toBe("");
  });

  test("formula injection dinetralkan di semua jalur ekspor", () => {
    expect(csvFormulaSafe("=2+5+cmd|' /C calc")).toBe("'=2+5+cmd|' /C calc");
    expect(csvFormulaSafe("+SUM(A1:A9)")).toBe("'+SUM(A1:A9)");
    expect(csvFormulaSafe("@2+2")).toBe("'@2+2");
    expect(csvFormulaSafe("  =2+2")).toBe("'  =2+2");
    expect(csvFormulaSafe("demam ringan")).toBe("demam ringan");
    expect(csvEscape("=2+2")).toBe("'=2+2");
    const csv = buildCycleExportCsv([
      row({ referral_reason: '=HYPERLINK("http://jahat","klik")' }),
    ]);
    expect(csv).toContain("\"'=HYPERLINK");
  });

  test("idempoten: baris sama menghasilkan file yang persis sama", () => {
    const rows = [
      row(),
      row({
        child_alias: "BAL-002",
        task_status: "ASSIGNED",
        outcome_code: null,
        outcome_at: null,
      }),
    ];
    expect(buildCycleExportCsv(rows)).toBe(buildCycleExportCsv(rows));
  });
});

describe("exportReasonCodes", () => {
  test("menerima string JSON DB maupun array ter-parse", () => {
    expect(exportReasonCodes('[{"code":"A"},{"code":"B"}]')).toBe("A; B");
    expect(exportReasonCodes([{ code: "A" }, "B", { detail: "x" }])).toBe(
      "A; B",
    );
    expect(exportReasonCodes("bukan json")).toBe("");
    expect(exportReasonCodes(null)).toBe("");
  });
});

describe("cycleExportFilename", () => {
  test("periode yyyy-mm aman untuk nama file", () => {
    expect(cycleExportFilename("2026-11")).toBe("hasil-kunjungan-2026-11.csv");
    expect(cycleExportFilename("../jahat/x")).toBe(
      "hasil-kunjungan-jahatx.csv",
    );
    expect(cycleExportFilename("")).toBe("hasil-kunjungan-siklus.csv");
  });
});
