import { describe, expect, test } from "bun:test";
import {
  AGENT_TOOLS,
  draftHouseholdBrief,
  draftReminderMessage,
  getChildHistory,
  getCoverageByRt,
  proposeHomeVisitQueue,
  scanAll,
  scanTriage,
  type AgentToolDataset,
} from "@server/modules/agent/domain/agentTools";
import {
  DATA_QUALITY_ISSUE_CODES,
  type DataQualityIssueCode,
} from "../src/shared/types";
import type {
  ChildInput,
  ImmunizationInput,
  MeasurementInput,
} from "../src/shared/types";
import {
  DATA_QUALITY_ISSUE_LABEL,
  describeToolCall,
} from "@server/modules/agent/domain/agentTrace";
import { executeAgentTool } from "@server/modules/agent/service/llmAgent/dispatch";
import { SYSTEM_PROMPT } from "@server/modules/agent/service/llmAgent/prompt";

const PERIOD = "2026-11";

type TestChild = ChildInput & { has_kia_book?: number; child_name?: string };

const child = (id: string, alias: string, dob = "2023-01-08"): TestChild => ({
  id,
  child_alias: alias,
  date_of_birth: dob,
  sex: "P",
  rt_rw: "RT 01/RW 05",
  status: "ACTIVE",
  has_kia_book: 1,
});

const meas = (
  child_id: string,
  period: string,
  weight_kg: number,
  opts: {
    date?: string;
    marker?: string | null;
    height?: number | null;
  } = {},
): MeasurementInput => ({
  child_id,
  measured_date: opts.date ?? `${period}-15`,
  period_label: period,
  weight_kg,
  height_cm: opts.height ?? null,
  status_marker_from_source: opts.marker ?? null,
});

const imm = (
  child_id: string,
  antigen: string,
  dose_status: string,
  due_date: string | null,
): ImmunizationInput => ({ child_id, antigen, dose_status, due_date });

/** Dataset uji dengan perwakilan kedua jalur dan anak bersih. */
function dataset(): AgentToolDataset {
  const children: TestChild[] = [
    child("CLEAN_FLAG", "BAL-001"), // imunisasi terlewat, data lengkap
    child("CLEAN_BGM", "BAL-002"), // BGM dari sumber pada data lengkap
    child("CLEAN_OK", "BAL-003"), // bersih, tanpa flag
    child("NO_MEAS", "BAL-004"), // tidak ada catatan timbang
    child("STALE", "BAL-005"), // catatan terakhir terlalu basi
    child("BAD_ROW", "BAL-006"), // tanggal dan berat tidak masuk akal
    child("IMM_DATE", "BAL-007"), // imunisasi tanpa tanggal terbaca
    child("CONFLICT", "BAL-008"), // duplikat dan konflik
    child("EMPTY_KEY", "BAL-009", ""), // field kunci kosong
    child("JUMP", "BAL-010"), // lonjakan berat tidak masuk akal
  ];
  children[8].sex = "";
  children[8].rt_rw = "";
  const measurements: MeasurementInput[] = [
    meas("CLEAN_FLAG", "2026-10", 12.6),
    meas("CLEAN_FLAG", "2026-11", 12.7),
    meas("CLEAN_BGM", "2026-10", 12.6),
    meas("CLEAN_BGM", "2026-11", 12.7, { marker: "BGM" }),
    meas("CLEAN_OK", "2026-10", 10.2),
    meas("CLEAN_OK", "2026-11", 10.4),
    meas("STALE", "2026-05", 10.0),
    meas("STALE", "2026-06", 10.2),
    meas("BAD_ROW", "2026-10", 10.0),
    meas("BAD_ROW", "2026-02", 250, { date: "2026-02-31" }),
    meas("IMM_DATE", "2026-10", 10.0),
    meas("IMM_DATE", "2026-11", 10.2),
    meas("CONFLICT", "2026-11", 10.4),
    meas("CONFLICT", "2026-11", 12.0),
    meas("EMPTY_KEY", "2026-10", 10.0),
    meas("EMPTY_KEY", "2026-11", 10.2),
    meas("JUMP", "2026-10", 10.0),
    meas("JUMP", "2026-11", 24.0),
  ];
  const immunizations: ImmunizationInput[] = [
    imm("CLEAN_FLAG", "MR1", "MISSED", "2026-02-12"),
    imm("CLEAN_OK", "BCG", "GIVEN", "2025-06-12"),
    imm("IMM_DATE", "MR1", "MISSED", null),
    imm("CONFLICT", "MR1", "GIVEN", "2026-03-10"),
    imm("CONFLICT", "MR1", "GIVEN", "2026-03-10"),
    imm("CONFLICT", "MR1", "MISSED", "2026-03-10"),
  ];
  return { children, measurements, immunizations };
}

describe("triage sadar ketidakpastian (UNIDA-533)", () => {
  test("memisahkan jalur kunjungan dan verifikasi data tanpa menghilangkan anak", () => {
    const ds = dataset();
    const result = scanTriage(ds, PERIOD);
    const visit = result.needs_visit_flags.map((f) => f.child_alias);
    const verification = result.needs_verification_items.map(
      (v) => v.child_alias,
    );

    // Anak data lengkap yang terflag tetap di jalur kunjungan.
    expect(visit).toEqual(["BAL-001", "BAL-002"]);
    expect(result.needs_visit).toBe(2);
    expect(result.needs_visit_flags[0].codes).toContain("IMMUNIZATION_MISSED");
    // BGM dari sumber tetap review bidan, maknanya tidak diubah.
    expect(result.needs_visit_flags[1].codes).toEqual(["SOURCE_MARKER_BGM"]);
    expect(result.needs_visit_flags[1].needs_midwife_review).toBe(true);

    // Anak bermasalah tidak dipaksakan jadi flag kunjungan, tetap tercatat.
    expect(verification).toEqual([
      "BAL-004",
      "BAL-005",
      "BAL-006",
      "BAL-007",
      "BAL-008",
      "BAL-009",
      "BAL-010",
    ]);
    expect(result.needs_verification).toBe(verification.length);
    expect(scanAll(ds, PERIOD).map((f) => f.child_alias)).toEqual(visit);
    // Anak bersih tidak masuk keduanya.
    expect(visit).not.toContain("BAL-003");
    expect(verification).not.toContain("BAL-003");
  });

  test("setiap alasan verifikasi menyebut masalah data spesifik dalam bahasa bidan", () => {
    const byAlias = new Map(
      scanTriage(dataset(), PERIOD).needs_verification_items.map((v) => [
        v.child_alias,
        v,
      ]),
    );
    const expectCodes = (alias: string, codes: DataQualityIssueCode[]) => {
      const item = byAlias.get(alias);
      expect(item).toBeDefined();
      expect(item?.issue_codes).toEqual(codes);
      expect(item?.reasons.length).toBeGreaterThan(0);
      expect(item?.reasons.join(" ")).not.toContain("—");
    };
    expectCodes("BAL-004", ["NO_MEASUREMENT"]);
    expect(byAlias.get("BAL-004")?.reasons[0]).toContain(
      "Belum ada catatan timbang",
    );
    expectCodes("BAL-005", ["STALE_LATEST_MEASUREMENT"]);
    expect(byAlias.get("BAL-005")?.reasons[0]).toContain("terlalu lama");
    expectCodes("BAL-006", ["INVALID_MEASUREMENT_DATE", "INVALID_WEIGHT"]);
    expectCodes("BAL-007", ["IMMUNIZATION_MISSING_DATE"]);
    expect(byAlias.get("BAL-007")?.reasons[0]).toContain("MR1");
    expectCodes("BAL-008", [
      "DUPLICATE_MEASUREMENT_PERIOD",
      "CONFLICTING_MEASUREMENT",
      "DUPLICATE_IMMUNIZATION",
      "CONFLICTING_IMMUNIZATION",
    ]);
    expectCodes("BAL-009", ["KEY_FIELD_MISSING", "INVALID_DATE_OF_BIRTH"]);
    expectCodes("BAL-010", ["IMPLAUSIBLE_WEIGHT_CHANGE"]);
    for (const code of DATA_QUALITY_ISSUE_CODES) {
      expect(DATA_QUALITY_ISSUE_LABEL[code]).toBeTruthy();
    }
  });

  test("mendeteksi tanggal penimbangan tidak cocok, sebelum lahir, dan setelah periode", () => {
    const ds = dataset();
    ds.children = [child("X", "BAL-901", "2024-05-10")];
    ds.measurements = [
      meas("X", "2026-11", 12.0, { date: "2026-10-15" }),
      meas("X", "2026-12", 12.2, { date: "2026-12-20" }),
      meas("X", "2026-06", 8.0, { date: "2024-01-01" }),
      meas("X", "BAD", 9.0, { date: "2026-07-15" }),
    ];
    ds.immunizations = [];
    const item = scanTriage(ds, PERIOD).needs_verification_items[0];
    expect(item.issue_codes).toContain("DATE_PERIOD_MISMATCH");
    expect(item.issue_codes).toContain("MEASUREMENT_AFTER_PERIOD");
    expect(item.issue_codes).toContain("MEASUREMENT_BEFORE_BIRTH");
    expect(item.issue_codes).toContain("INVALID_MEASUREMENT_PERIOD");
  });

  test("propose dan draft menolak alias jalur verifikasi dengan kode dan alasan jelas", () => {
    const ds = dataset();
    const proposal = proposeHomeVisitQueue(
      ds,
      {
        period: PERIOD,
        items: [
          { child_alias: "BAL-004" },
          { child_alias: "BAL-007" },
          { child_alias: "BAL-001" },
          { child_alias: "BAL-002" },
        ],
      },
      PERIOD,
    );
    expect(proposal.queue.map((q) => q.child_alias)).toEqual(["BAL-001"]);
    expect(proposal.rejected.map((r) => [r.child_alias, r.code])).toEqual([
      ["BAL-004", "NEEDS_VERIFICATION"],
      ["BAL-007", "NEEDS_VERIFICATION"],
      ["BAL-002", "BGM_ONLY"],
    ]);
    expect(proposal.rejected[0].reason).toContain("verifikasi");
    expect(proposal.rejected[0].reason).not.toContain("—");
    expect(proposal.notes.join(" ")).toContain("perlu verifikasi data");

    const draft = draftReminderMessage(
      ds,
      { period: PERIOD, child_alias: "BAL-004" },
      PERIOD,
    );
    expect(draft.ok).toBe(false);
    if (draft.ok) throw new Error("draft seharusnya ditolak");
    expect(draft.rejection.code).toBe("NEEDS_VERIFICATION");
    expect(draft.rejection.reason).toContain("verifikasi");
    expect(draft.rejection.reason).not.toContain("—");
    const draftClean = draftReminderMessage(
      ds,
      { period: PERIOD, child_alias: "BAL-001" },
      PERIOD,
    );
    expect(draftClean.ok).toBe(true);
  });

  test("output scan_missing_services memuat ringkasan dua jalur dan jejak mencatat keduanya", () => {
    const ds = dataset();
    const steps: any[] = [];
    const out = executeAgentTool(
      "scan_missing_services",
      "scan_missing_services",
      { period: PERIOD },
      { dataset: ds, period: PERIOD, steps },
    );
    const result = out.result as any;
    expect(result.summary).toEqual({ needs_visit: 2, needs_verification: 7 });
    expect(result.ringkasan).toContain("2 anak perlu kunjungan");
    expect(result.ringkasan).toContain("7 anak perlu verifikasi data");
    expect(result.ringkasan).not.toContain("—");
    expect(result.shown.map((f: any) => f.child_alias)).toEqual([
      "BAL-001",
      "BAL-002",
    ]);
    expect(result.verification_shown.map((v: any) => v.child_alias)).toEqual([
      "BAL-004",
      "BAL-005",
      "BAL-006",
      "BAL-007",
      "BAL-008",
      "BAL-009",
      "BAL-010",
    ]);
    expect(result.verification_shown[0].reasons.join(" ")).toContain(
      "Belum ada catatan timbang",
    );
    expect(steps[0].output).toMatchObject({
      needs_visit: 2,
      needs_verification: 7,
    });
    const trace = describeToolCall(steps[0].name, steps[0].output, {
      taskCount: 2,
      referralPending: 1,
    });
    expect(trace.facts).toContainEqual({
      label: "Anak perlu kunjungan atau review bidan",
      value: 2,
    });
    expect(trace.facts).toContainEqual({
      label: "Anak perlu verifikasi data",
      value: 7,
    });
    expect(trace.description).not.toContain("—");
  });

  test("riwayat, brief, dan cakupan RT mengenali jalur verifikasi tanpa PII", () => {
    const ds = dataset();
    (ds.children[3] as any).child_name = "Nama Rahasia Anak";
    (ds.children[3] as any).mother_phone = "628999000111";
    const history = getChildHistory(ds, "BAL-004", PERIOD);
    expect(history.scan).toBeNull();
    expect(history.data_verification?.issue_codes).toEqual(["NO_MEASUREMENT"]);
    const brief = draftHouseholdBrief(ds, "BAL-004", PERIOD);
    expect(brief.brief).toContain("verifikasi data register");
    expect(brief.brief).toContain("Belum ada catatan timbang");
    expect(brief.brief).not.toContain("Nama Rahasia Anak");
    const cov = getCoverageByRt(ds, PERIOD);
    expect(cov[0].flagged_children).toBe(2);
    expect(cov.reduce((sum, r) => sum + r.verification_children, 0)).toBe(7);
    const tool = AGENT_TOOLS.find(
      (t: any) => t.function.name === "scan_missing_services",
    ) as any;
    expect(tool.function.description).toContain("verifikasi data");
    expect(SYSTEM_PROMPT).toContain("verifikasi data");
    expect(SYSTEM_PROMPT).toContain("bukan diagnosis");
    expect(SYSTEM_PROMPT).not.toContain("—");
  });
});
