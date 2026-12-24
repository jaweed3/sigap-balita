import { describe, expect, test } from "bun:test";
import { buildCapacityQueue } from "@server/modules/agent/domain/capacityQueue";
import {
  proposeHomeVisitQueue,
  scanAll,
  scanTriage,
  type AgentToolDataset,
} from "@server/modules/agent/domain/agentTools";
import { describeToolCall } from "@server/modules/agent/domain/agentTrace";
import { executeAgentTool } from "@server/modules/agent/service/llmAgent/dispatch";
import { SYSTEM_PROMPT } from "@server/modules/agent/service/llmAgent/prompt";
import type {
  ChildInput,
  ImmunizationInput,
  MeasurementInput,
} from "@shared/types";

const PERIOD = "2026-11";

type TestChild = ChildInput & { has_kia_book?: number; child_name?: string };

const child = (
  id: string,
  alias: string,
  rt_rw: string,
  dob = "2024-03-10",
): TestChild => ({
  id,
  child_alias: alias,
  date_of_birth: dob,
  sex: "P",
  rt_rw,
  status: "ACTIVE",
  has_kia_book: 1,
});

const meas = (
  child_id: string,
  period: string,
  weight_kg: number,
  marker: string | null = null,
): MeasurementInput => ({
  child_id,
  measured_date: `${period}-15`,
  period_label: period,
  weight_kg,
  height_cm: null,
  status_marker_from_source: marker,
});

/**
 * Dataset kanonis: enam anak pada jalur perlu kunjungan dengan skor menurun
 * (A 100, B 75, C 50, D 50, E 20, F 20), satu BGM saja (G), dan satu anak
 * tanpa timbangan (V) yang masuk jalur verifikasi data UNIDA-533.
 * K1 mengampu RT 01/RW 05 dan RT 02/RW 05, K2 mengampu RT 03/RW 05.
 */
function dataset(): AgentToolDataset {
  const children: TestChild[] = [
    child("A", "BAL-101", "RT 01/RW 05"),
    child("B", "BAL-102", "RT 01/RW 05"),
    child("C", "BAL-103", "RT 01/RW 05"),
    child("D", "BAL-104", "RT 02/RW 05"),
    child("E", "BAL-105", "RT 02/RW 05"),
    child("F", "BAL-106", "RT 03/RW 05"),
    child("G", "BAL-107", "RT 03/RW 05"),
    child("V", "BAL-108", "RT 01/RW 05"),
  ];
  children[0].child_name = "Nama Rahasia A";
  const measurements: MeasurementInput[] = [
    meas("A", "2026-08", 10.0),
    meas("A", "2026-09", 9.9),
    meas("B", "2026-08", 10.0),
    meas("B", "2026-09", 9.9),
    meas("C", "2026-09", 10.0),
    meas("D", "2026-10", 10.0),
    meas("D", "2026-11", 9.9),
    meas("E", "2026-10", 10.0),
    meas("F", "2026-10", 10.0),
    meas("G", "2026-11", 10.0, "BGM"),
  ];
  const immunizations: ImmunizationInput[] = [
    {
      child_id: "A",
      antigen: "MR1",
      dose_status: "MISSED",
      due_date: "2026-02-12",
    },
    {
      child_id: "D",
      antigen: "MR1",
      dose_status: "MISSED",
      due_date: "2026-02-12",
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

function queue(capacityPerKader: number) {
  const ds = dataset();
  const triage = scanTriage(ds, PERIOD);
  return buildCapacityQueue({
    period: PERIOD,
    flags: triage.needs_visit_flags,
    children: ds.children,
    kaderAssignments: ds.kaderAssignments,
    capacityPerKader,
  });
}

describe("antrean kunjungan sadar kapasitas (UNIDA-532)", () => {
  test("memakai flag jalur kunjungan kanonis, bukan jalur verifikasi atau BGM saja", () => {
    const ds = dataset();
    const triage = scanTriage(ds, PERIOD);
    expect(triage.needs_verification_items.map((v) => v.child_alias)).toEqual([
      "BAL-108",
    ]);
    expect(scanAll(ds, PERIOD).map((f) => f.child_alias)).toContain("BAL-107");
    const result = queue(6);
    const all = [...result.active_queue, ...result.waitlist].map(
      (i) => i.child_alias,
    );
    expect(all).toEqual([
      "BAL-101",
      "BAL-102",
      "BAL-103",
      "BAL-104",
      "BAL-105",
      "BAL-106",
    ]);
    expect(all).not.toContain("BAL-107");
    expect(all).not.toContain("BAL-108");
    expect(result.summary.eligible).toBe(6);
    expect(result.summary.capacity_per_kader).toBe(6);
    expect(result.summary.total_capacity).toBe(12);
  });

  test("kapasitas nol: tidak ada tugas aktif, semua masuk waitlist terurut", () => {
    const result = queue(0);
    expect(result.active_queue).toEqual([]);
    expect(result.waitlist.map((i) => i.child_alias)).toEqual([
      "BAL-101",
      "BAL-102",
      "BAL-103",
      "BAL-104",
      "BAL-105",
      "BAL-106",
    ]);
    expect(result.waitlist.map((i) => i.priority_score)).toEqual([
      100, 75, 50, 50, 20, 20,
    ]);
    expect(
      result.waitlist.every((i) => i.status === "WAITLISTED_NO_TASK"),
    ).toBe(true);
    expect(result.summary.total_capacity).toBe(0);
    expect(result.summary.notes.join(" ")).toContain("Kapasitas kader 0");
    expect(result.summary.notes[0]).toContain("hasil pindai terakhir");
    expect(result.summary.notes[0]).not.toContain("menunggu persetujuan");
    expect(
      result.waitlist.every(
        (i) =>
          i.reason.includes("belum dibuatkan tugas aktif") &&
          !i.reason.includes("—"),
      ),
    ).toBe(true);
    expect(result.summary.notes.join(" ")).not.toContain("—");
  });

  test("kapasitas penuh: semua muat antrean aktif dan waitlist kosong", () => {
    const result = queue(6);
    expect(result.waitlist).toEqual([]);
    expect(result.active_queue.map((i) => i.child_alias)).toEqual([
      "BAL-101",
      "BAL-102",
      "BAL-103",
      "BAL-104",
      "BAL-105",
      "BAL-106",
    ]);
    expect(
      result.active_queue.every(
        (i) => i.status === "ACTIVE_PENDING_MIDWIFE_APPROVAL",
      ),
    ).toBe(true);
    expect(
      result.active_queue.every(
        (i) => i.reason.includes("muat kapasitas") && !i.reason.includes("—"),
      ),
    ).toBe(true);
    expect(result.summary.active_count).toBe(6);
    expect(result.summary.waitlist_count).toBe(0);
  });

  test("overflow masuk waitlist terurut, tanpa anak hilang dan tanpa risiko rendah mengalahkan risiko tinggi pada kader yang sama", () => {
    const result = queue(2);
    expect(result.summary.active_count + result.summary.waitlist_count).toBe(6);
    expect(result.summary.active_count).toBeLessThan(6);
    expect(result.summary.waitlist_count).toBeGreaterThan(0);
    expect(result.active_queue.map((i) => i.child_alias)).toEqual([
      "BAL-101",
      "BAL-102",
      "BAL-106",
    ]);
    expect(result.waitlist.map((i) => i.child_alias)).toEqual([
      "BAL-103",
      "BAL-104",
      "BAL-105",
    ]);
    expect(result.waitlist.map((i) => i.priority_score)).toEqual([50, 50, 20]);
    expect(
      result.waitlist.every((i) => i.status === "WAITLISTED_NO_TASK"),
    ).toBe(true);
    expect(result.waitlist[0].reason).toContain("kapasitas Kader Satu penuh");
    expect(result.waitlist[0].reason).toContain("belum dibuatkan tugas aktif");
    // Pada K1 (RT 01 + RT 02), tidak ada skor lebih rendah yang muat
    // sementara skor lebih tinggi masuk daftar tunggu.
    const k1Active = result.active_queue.filter(
      (i) => i.kader_user_id === "K1",
    );
    const k1Wait = result.waitlist.filter((i) => i.kader_user_id === "K1");
    expect(
      Math.min(...k1Active.map((i) => i.priority_score)),
    ).toBeGreaterThanOrEqual(Math.max(...k1Wait.map((i) => i.priority_score)));
    expect(k1Active.length).toBe(2);
  });

  test("anak risiko tertinggi selalu muat dan tidak kalah oleh risiko rendah", () => {
    for (const capacity of [1, 2, 3, 4, 5, 6]) {
      const result = queue(capacity);
      expect(result.active_queue[0].child_alias, `kapasitas ${capacity}`).toBe(
        "BAL-101",
      );
      expect(result.active_queue[0].priority_score).toBe(100);
      expect(result.active_queue[0].kader_label).toBe("Kader Satu");
    }
  });

  test("mengubah kapasitas menyusun ulang antrean aktif dan daftar tunggu", () => {
    const small = queue(1);
    const medium = queue(3);
    const large = queue(6);
    expect(small.summary.active_count).toBe(2); // K1 1 anak + K2 1 anak
    expect(medium.summary.active_count).toBe(4); // K1 3 anak + K2 1 anak
    expect(large.summary.active_count).toBe(6);
    expect(small.summary.waitlist_count).toBe(4);
    expect(medium.summary.waitlist_count).toBe(2);
    expect(large.summary.waitlist_count).toBe(0);
    expect(small.waitlist.map((i) => i.child_alias)).toContain("BAL-103");
    expect(medium.active_queue.map((i) => i.child_alias)).toContain("BAL-103");
    // Skor urutan aktif tetap transparan mengikuti aturan flag kanonis.
    expect(medium.active_queue.map((i) => i.priority_score)).toEqual([
      100, 75, 50, 20,
    ]);
  });

  test("pengelompokan per RT benar dan kapasitas kader total lintas RT dihormati", () => {
    const result = queue(2);
    expect(result.groups_per_rt.map((g) => g.rt_rw)).toEqual([
      "RT 01/RW 05",
      "RT 02/RW 05",
      "RT 03/RW 05",
    ]);
    const rt1 = result.groups_per_rt[0];
    expect(rt1.kader_user_id).toBe("K1");
    expect(rt1.capacity).toBe(2);
    expect(rt1.active_aliases).toEqual(["BAL-101", "BAL-102"]);
    expect(rt1.waitlist_aliases).toEqual(["BAL-103"]);
    const rt2 = result.groups_per_rt[1];
    expect(rt2.kader_user_id).toBe("K1");
    expect(rt2.active_aliases).toEqual([]);
    expect(rt2.waitlist_aliases).toEqual(["BAL-104", "BAL-105"]);
    const rt3 = result.groups_per_rt[2];
    expect(rt3.kader_user_id).toBe("K2");
    expect(rt3.active_aliases).toEqual(["BAL-106"]);
    expect(rt3.waitlist_aliases).toEqual([]);
    // K1 mengampu dua RT tetapi kapasitas totalnya tetap 2, bukan 2 per RT.
    expect(
      result.active_queue.filter((i) => i.kader_user_id === "K1").length,
    ).toBe(2);
    expect(result.summary.notes.join(" ")).toContain(
      "Kapasitas per kader berlaku total untuk seluruh RT",
    );
  });

  test("tanpa data kader: asumsi satu kader per RT dinyatakan eksplisit", () => {
    const ds = dataset();
    const result = buildCapacityQueue({
      period: PERIOD,
      flags: scanTriage(ds, PERIOD).needs_visit_flags,
      children: ds.children,
      capacityPerKader: 2,
    });
    expect(result.summary.kader_count).toBe(0);
    expect(result.summary.rt_count).toBe(3);
    expect(result.summary.total_capacity).toBe(6);
    expect(result.summary.assumption).toContain("satu kader per RT");
    expect(result.summary.notes.join(" ")).toContain("satu kader per RT");
    expect(result.active_queue.every((i) => i.kader_user_id === null)).toBe(
      true,
    );
    expect(result.active_queue.length).toBe(5); // 2 per RT 01, 2 RT 02, 1 RT 03
    expect(result.waitlist.map((i) => i.child_alias)).toEqual(["BAL-103"]);
  });

  test("propose dan output scan mengungkap kapasitas, waitlist, dan menolak alias verifikasi tanpa PII", () => {
    const ds = dataset();
    const steps: any[] = [];
    const scanOut = executeAgentTool(
      "scan_missing_services",
      "scan_missing_services",
      { period: PERIOD },
      { dataset: ds, period: PERIOD, steps },
    ).result as any;
    expect(scanOut.capacity).toMatchObject({
      capacity_per_kader: 6,
      total_capacity: 12,
      eligible: 6,
      active_count: 6,
      waitlist_count: 0,
    });
    expect(scanOut.ringkasan).toContain("6 muat antrean aktif");
    expect(scanOut.ringkasan).not.toContain("—");
    expect(steps[0].output).toMatchObject({
      capacity_per_kader: 6,
      active_count: 6,
      waitlist_count: 0,
    });
    const trace = describeToolCall(steps[0].name, steps[0].output, {
      taskCount: 6,
      referralPending: 0,
    });
    expect(trace.facts).toContainEqual({
      label: "Kapasitas per kader",
      value: 6,
    });
    expect(trace.facts).toContainEqual({
      label: "Anak muat antrean aktif",
      value: 6,
    });
    expect(trace.description).not.toContain("—");

    const proposal = proposeHomeVisitQueue(
      ds,
      {
        period: PERIOD,
        items: [
          { child_alias: "BAL-108" }, // verifikasi data
          { child_alias: "BAL-107" }, // BGM saja
          { child_alias: "BAL-101" },
        ],
      },
      PERIOD,
    );
    expect(proposal.rejected.map((r) => r.code)).toEqual([
      "NEEDS_VERIFICATION",
      "BGM_ONLY",
    ]);
    expect(proposal.queue.length).toBe(1);
    expect(proposal.queue[0].alasan_urutan).toContain("Urutan 1");
    expect(proposal.capacity_summary.capacity_per_kader).toBe(6);
    expect(
      proposal.waitlist.every((w) => w.status === "WAITLISTED_NO_TASK"),
    ).toBe(true);
    expect(proposal.notes.join(" ")).toContain("daftar tunggu");
    const serialized = JSON.stringify(proposal);
    expect(serialized).not.toContain("Nama Rahasia A");
    expect(serialized).not.toContain("—");
    expect(SYSTEM_PROMPT).toContain("6 kunjungan per kader per minggu");
    expect(SYSTEM_PROMPT).toContain("daftar tunggu terprioritas");
    expect(SYSTEM_PROMPT).not.toContain("—");
  });
});
