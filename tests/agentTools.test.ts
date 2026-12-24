import { describe, expect, test } from "bun:test";
import {
  AGENT_TOOL_NAMES,
  AGENT_TOOLS,
  computeSkdnTool,
  draftHouseholdBrief,
  getChildHistory,
  getCoverageByRt,
  getKaderWorkload,
  getRegisterOverview,
  proposeHomeVisitQueue,
  scanAll,
  scanView,
  type AgentToolDataset,
} from "@server/modules/agent/domain/agentTools";
import { describeToolCall } from "@server/modules/agent/domain/agentTrace";
import type {
  ChildInput,
  ImmunizationInput,
  MeasurementInput,
} from "@shared/types";

const PERIOD = "2026-11";

function dataset(): AgentToolDataset {
  const child = (
    id: string,
    alias: string,
    dob: string,
    rt: string,
    kia = 1,
  ): ChildInput & { has_kia_book: number } => ({
    id,
    child_alias: alias,
    date_of_birth: dob,
    sex: "P",
    rt_rw: rt,
    status: "ACTIVE",
    has_kia_book: kia,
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
  const children = [
    child("A", "BAL-001", "2023-01-08", "RT 01/RW 05"),
    child("B", "BAL-002", "2025-01-09", "RT 02/RW 05"),
    child("C", "BAL-003", "2025-05-12", "RT 02/RW 05", 0),
    child("D", "BAL-004", "2023-11-06", "RT 03/RW 05"),
  ];
  const measurements = [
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
      child_id: "B",
      antigen: "MR1",
      dose_status: "MISSED",
      due_date: "2026-02-12",
    },
    {
      child_id: "C",
      antigen: "BCG",
      dose_status: "GIVEN",
      due_date: "2025-06-12",
    },
  ];
  return {
    children,
    measurements,
    immunizations,
    kaderAssignments: [
      { kader_user_id: "K1", kader_label: "Kader Satu", rt_rw: "RT 01/RW 05" },
      { kader_user_id: "K1", kader_label: "Kader Satu", rt_rw: "RT 02/RW 05" },
      { kader_user_id: "K2", kader_label: "Kader Dua", rt_rw: "RT 03/RW 05" },
    ],
  };
}

describe("agentTools", () => {
  test("overview menghitung register, periode, dan sebaran RT", () => {
    const o = getRegisterOverview(dataset(), PERIOD);
    expect(o.children_active).toBe(4);
    expect(o.has_kia_book_count).toBe(3);
    expect(o.periods_available).toEqual(["2026-09", "2026-10", "2026-11"]);
    expect(o.current_period_has_measurements).toBe(true);
    expect(o.rt_list).toContainEqual({ rt_rw: "RT 02/RW 05", children: 2 });
  });

  test("compute_skdn dan scan kanonis memakai domain yang sama", () => {
    const ds = dataset();
    expect(computeSkdnTool(ds, PERIOD)).toMatchObject({
      S: 4,
      K: 3,
      D: 3,
      N: 2,
    });
    const flags = scanAll(ds, PERIOD);
    expect(flags.map((f) => f.child_alias)).toContain("BAL-002");
    // Saringan untuk model tidak mengubah hasil kanonis penuh.
    expect(scanView(flags, { minPriority: 999 }).length).toBeGreaterThanOrEqual(
      0,
    );
    expect(scanView(flags, { minPriority: 0, limit: 1 }).length).toBe(1);
    expect(flags.length).toBeGreaterThan(1);
  });

  test("riwayat anak menyelesaikan alias, tren berat, dan imunisasi terlewat", () => {
    const h = getChildHistory(dataset(), "bal-002", PERIOD);
    expect(h.rt_rw).toBe("RT 02/RW 05");
    expect(h.last_weight_change_kg).toBe(-0.1);
    expect(h.immunizations.missed).toEqual(["MR1"]);
    expect(h.scan?.codes).toContain("WEIGHT_NOT_UP");
    expect(() => getChildHistory(dataset(), "BAL-999", PERIOD)).toThrow(
      /tidak ditemukan/,
    );
  });

  test("cakupan per RT dan beban kader mengelompokkan dengan benar", () => {
    const cov = getCoverageByRt(dataset(), PERIOD);
    const rt2 = cov.find((r) => r.rt_rw === "RT 02/RW 05");
    expect(rt2?.children).toBe(2);
    expect(rt2?.flagged_children).toBeGreaterThanOrEqual(1);
    expect(rt2?.missed_immunizations).toBe(1);
    expect(rt2?.kader_user_id).toBe("K1");

    const work = getKaderWorkload(dataset());
    expect(work.find((k) => k.kader_user_id === "K1")?.rt_rw_list).toEqual([
      "RT 01/RW 05",
      "RT 02/RW 05",
    ]);
    expect(work).toHaveLength(2);
  });

  test("brief SAJI memuat alasan, checklist, dan dosis kejar tanpa diagnosis", () => {
    const brief = draftHouseholdBrief(dataset(), "BAL-002", PERIOD);
    expect(brief.brief).toContain("S — Salam");
    expect(brief.brief).toContain("I — Ingatkan");
    expect(brief.brief).toContain("MR1");
    expect(brief.brief).toContain("bukan kesimpulan gizi/diagnosis");
    expect(brief.reasons.length).toBeGreaterThan(0);
    expect(brief.counseling_points.join(" ")).toContain("imunisasi kejar");
  });

  test("katalog mendaftarkan propose_home_visit_queue dengan skema yang ketat", () => {
    expect(AGENT_TOOL_NAMES).toContain("propose_home_visit_queue");
    const tool = AGENT_TOOLS.find(
      (t: any) => t.function.name === "propose_home_visit_queue",
    ) as any;
    expect(tool).toBeDefined();
    expect(tool.function.parameters.required).toEqual(["period", "items"]);
    expect(tool.function.parameters.additionalProperties).toBe(false);
    expect(Object.keys(tool.function.parameters.properties)).toEqual([
      "period",
      "items",
    ]);
    expect(tool.function.parameters.properties.items.items.properties).toEqual({
      child_alias: expect.any(Object),
      reason: expect.any(Object),
    });
    expect(JSON.stringify(tool).toLowerCase()).not.toMatch(
      /child_name|nik|mother_phone|mother_name/,
    );
  });

  test("usulan valid menghasilkan antrean pending dengan skor dan alasan kanonis", () => {
    const ds = dataset();
    const flags = scanAll(ds, PERIOD);
    const proposal = proposeHomeVisitQueue(
      ds,
      {
        period: "2026-10", // dikunci server ke periode run
        items: [
          {
            child_alias: "BAL-002",
            reason:
              "Karangan model: prioritas tertinggi karena alasan dibuat-buat",
          },
          { child_alias: "bal-001", reason: "Karangan model kedua" },
        ],
      },
      PERIOD,
    );
    expect(proposal.period).toBe(PERIOD);
    expect(proposal.status).toBe("PENDING_MIDWIFE_APPROVAL");
    expect(proposal.rejected).toEqual([]);
    expect(proposal.notes.join(" ")).toContain(
      `Periode dikunci server ke ${PERIOD}`,
    );
    expect(proposal.notes.join(" ")).toContain("Alasan model diabaikan");
    // Urutan, skor, dan alasan seluruhnya dari scan kanonis, bukan urutan model.
    expect(proposal.queue.map((q) => q.child_alias)).toEqual([
      "BAL-001",
      "BAL-002",
    ]);
    expect(proposal.queue.map((q) => q.priority_score)).toEqual([50, 50]);
    expect(proposal.queue[1].codes).toEqual(flags[1].codes);
    expect(proposal.queue[1].reasons).toEqual(flags[1].reasons);
    expect(
      proposal.queue.every((q) => q.status === "PENDING_MIDWIFE_APPROVAL"),
    ).toBe(true);
    expect(JSON.stringify(proposal)).not.toContain("Karangan model");
    expect(scanAll(ds, PERIOD)).toEqual(flags); // tanpa efek samping
  });

  test("alias karangan, tidak terflag, BGM saja, dan duplikat ditolak dengan catatan", () => {
    const ds = dataset();
    const proposal = proposeHomeVisitQueue(
      ds,
      {
        period: PERIOD,
        items: [
          { child_alias: "BAL-999" },
          { child_alias: "Aisyah Putri" },
          { child_alias: "BAL-003" },
          { child_alias: "BAL-004" },
          { child_alias: "BAL-002" },
          { child_alias: "BAL-002" },
          { child_alias: "BAL-001" },
        ],
      },
      PERIOD,
    );
    expect(proposal.queue.map((q) => q.child_alias)).toEqual([
      "BAL-001",
      "BAL-002",
    ]);
    expect(proposal.rejected.map((r) => [r.child_alias, r.code])).toEqual([
      [undefined, "UNKNOWN_ALIAS"],
      [undefined, "UNKNOWN_ALIAS"],
      ["BAL-003", "NOT_FLAGGED"],
      ["BAL-004", "BGM_ONLY"],
      ["BAL-002", "DUPLICATE_ALIAS"],
    ]);
    expect(proposal.notes.join(" ")).toContain("5 usulan ditolak");
    expect(JSON.stringify(proposal)).not.toContain("Aisyah Putri");
  });

  test("argumen items bukan daftar → antrean kosong dengan catatan, bukan error diam", () => {
    const proposal = proposeHomeVisitQueue(
      dataset(),
      { period: PERIOD, items: "BAL-001" },
      PERIOD,
    );
    expect(proposal.queue).toEqual([]);
    expect(proposal.status).toBe("PENDING_MIDWIFE_APPROVAL");
    expect(proposal.notes.join(" ")).toContain("harus berupa daftar");
  });

  test("jejak agent menerjemahkan propose_home_visit_queue ke bahasa bidan", () => {
    const step = describeToolCall(
      "propose_home_visit_queue",
      {
        period: PERIOD,
        accepted: 2,
        rejected: 1,
        status: "PENDING_MIDWIFE_APPROVAL",
      },
      { taskCount: 2, referralPending: 0 },
    );
    expect(step.title).toMatch(/[a-z]/);
    expect(step.title).not.toBe("propose_home_visit_queue");
    expect(step.description).toContain("menunggu keputusan bidan");
    expect(step.facts).toContainEqual({
      label: "Status antrean",
      value: "Menunggu persetujuan bidan",
    });
    expect(step.description).not.toContain("—");
  });
});
