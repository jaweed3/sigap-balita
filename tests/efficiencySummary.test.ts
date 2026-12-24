import { describe, expect, test } from "bun:test";
import { buildCapacityQueue } from "@server/modules/agent/domain/capacityQueue";
import {
  DEFAULT_EFFICIENCY_MINUTES_PER_VISIT,
  buildEfficiencySummary,
  registeredChildrenInPeriod,
} from "@server/modules/agent/domain/efficiencySummary";
import { scanTriage } from "@server/modules/agent/domain/agentTools";
import type { AgentToolDataset } from "@server/modules/agent/domain/agentTools";
import { EFFICIENCY_SIMULATION_LABEL } from "@shared/types";
import type { CapacityQueue, ChildInput } from "@shared/types";

const PERIOD = "2026-11";

function child(
  id: string,
  alias: string,
  rt_rw: string,
  dob = "2024-03-10",
  status = "ACTIVE",
): ChildInput & { has_kia_book: number } {
  return {
    id,
    child_alias: alias,
    date_of_birth: dob,
    sex: "L",
    rt_rw,
    status,
    has_kia_book: 1,
  };
}

function meas(
  child_id: string,
  period: string,
  weight_kg: number,
  height_cm: number | null = null,
) {
  return {
    child_id,
    measured_date: `${period}-15`,
    period_label: period,
    weight_kg,
    height_cm,
    status_marker_from_source: null,
  };
}

/**
 * Skenario diketahui: 10 baris register, 8 balita aktif lahir sebelum
 * periode (populasi menyeluruh), 6 di antaranya terflag (2 RT, 3 anak per RT),
 * 2 sehat tanpa flag, 1 lahir setelah awal periode, 1 berstatus MOVED.
 */
function knownScenario() {
  const children = [
    child("A", "BAL-101", "RT 01/RW 05"),
    child("B", "BAL-102", "RT 01/RW 05"),
    child("C", "BAL-103", "RT 01/RW 05"),
    child("D", "BAL-104", "RT 02/RW 05"),
    child("E", "BAL-105", "RT 02/RW 05"),
    child("F", "BAL-106", "RT 02/RW 05"),
    child("H1", "BAL-107", "RT 01/RW 05"),
    child("H2", "BAL-108", "RT 02/RW 05"),
    child("FUTURE", "BAL-109", "RT 01/RW 05", "2026-12-01"),
    child("MOVED", "BAL-110", "RT 02/RW 05", "2024-03-10", "MOVED"),
  ];
  const measurements = [
    meas("A", "2026-08", 10.0),
    meas("A", "2026-09", 9.9),
    meas("B", "2026-08", 10.0),
    meas("B", "2026-09", 9.9),
    meas("C", "2026-09", 10.0),
    meas("D", "2026-10", 10.0),
    meas("D", "2026-11", 9.9),
    meas("E", "2026-10", 10.0),
    meas("F", "2026-10", 10.0),
    meas("H1", "2026-10", 10.0),
    meas("H1", "2026-11", 10.4),
    meas("H2", "2026-10", 10.0),
    meas("H2", "2026-11", 10.4),
  ];
  const dataset: AgentToolDataset = {
    children,
    measurements,
    immunizations: [],
  };
  return { children, dataset };
}

function queueFor(dataset: AgentToolDataset, capacityPerKader: number) {
  const triage = scanTriage(dataset, PERIOD);
  return buildCapacityQueue({
    period: PERIOD,
    flags: triage.needs_visit_flags,
    children: dataset.children,
    capacityPerKader,
  });
}

function emptyQueue(period = PERIOD): CapacityQueue {
  return {
    period,
    active_queue: [],
    waitlist: [],
    groups_per_rt: [],
    summary: {
      capacity_per_kader: 6,
      total_capacity: 0,
      eligible: 0,
      active_count: 0,
      waitlist_count: 0,
      kader_count: 0,
      rt_count: 0,
      assumption: null,
      notes: [],
    },
  };
}

describe("ringkasan efisiensi transparan (UNIDA-534)", () => {
  test("populasi menyeluruh mengikuti kriteria register yang dipindai pada periode", () => {
    const { children } = knownScenario();
    expect(registeredChildrenInPeriod(children, PERIOD)).toBe(8);
    expect(registeredChildrenInPeriod([], PERIOD)).toBe(0);
  });

  test("skenario diketahui: terarah 4, menyeluruh 8, hemat 4 kunjungan dan 50 persen", () => {
    const { children, dataset } = knownScenario();
    const capacityQueue = queueFor(dataset, 2);
    expect(capacityQueue.summary.eligible).toBe(6);
    expect(capacityQueue.summary.active_count).toBe(4);
    expect(capacityQueue.summary.waitlist_count).toBe(2);

    const result = buildEfficiencySummary({
      period: PERIOD,
      capacityQueue,
      children,
    });
    expect(result.period).toBe(PERIOD);
    expect(result.targeted_visits).toBe(4);
    expect(result.blanket_visits).toBe(8);
    expect(result.visits_saved).toBe(4);
    expect(result.savings_percent).toBe(50);
    expect(result.minutes_per_visit).toBe(DEFAULT_EFFICIENCY_MINUTES_PER_VISIT);
    expect(result.minutes_per_visit).toBe(30);
    expect(result.targeted_hours).toBe(2);
    expect(result.blanket_hours).toBe(4);
    expect(result.hours_saved).toBe(2);
    expect(result.simulation_label).toBe(EFFICIENCY_SIMULATION_LABEL);
  });

  test("antrean kosong dan kapasitas nol: 100 persen hemat, jam terarah nol", () => {
    const { children, dataset } = knownScenario();
    for (const capacityQueue of [emptyQueue(), queueFor(dataset, 0)]) {
      const result = buildEfficiencySummary({
        period: PERIOD,
        capacityQueue,
        children,
      });
      expect(result.targeted_visits).toBe(0);
      expect(result.blanket_visits).toBe(8);
      expect(result.visits_saved).toBe(8);
      expect(result.savings_percent).toBe(100);
      expect(result.targeted_hours).toBe(0);
      expect(result.blanket_hours).toBe(4);
      expect(result.hours_saved).toBe(4);
    }
  });

  test("semua anak terflag dan kapasitas penuh: selisih dan persentase nol", () => {
    const { children, dataset } = knownScenario();
    const allFlaggedChildren = children.filter(
      (c) => c.status === "ACTIVE" && c.date_of_birth <= `${PERIOD}-01`,
    );
    const allFlaggedDataset: AgentToolDataset = {
      children: allFlaggedChildren,
      measurements: dataset.measurements.filter(
        (m) =>
          !(m.child_id === "H1" || m.child_id === "H2") ||
          m.period_label !== PERIOD,
      ),
      immunizations: [],
    };
    const capacityQueue = queueFor(allFlaggedDataset, 6);
    expect(capacityQueue.summary.eligible).toBe(8);
    expect(capacityQueue.summary.active_count).toBe(8);
    expect(capacityQueue.summary.waitlist_count).toBe(0);

    const result = buildEfficiencySummary({
      period: PERIOD,
      capacityQueue,
      children: allFlaggedChildren,
    });
    expect(result.targeted_visits).toBe(8);
    expect(result.blanket_visits).toBe(8);
    expect(result.visits_saved).toBe(0);
    expect(result.savings_percent).toBe(0);
    expect(result.targeted_hours).toBe(4);
    expect(result.blanket_hours).toBe(4);
    expect(result.hours_saved).toBe(0);
  });

  test("data kosong: semua angka nol dan terdefinisi, tanpa pembagian nol", () => {
    const result = buildEfficiencySummary({
      period: "",
      capacityQueue: emptyQueue(""),
      children: [],
    });
    for (const value of [
      result.targeted_visits,
      result.blanket_visits,
      result.visits_saved,
      result.savings_percent,
      result.targeted_hours,
      result.blanket_hours,
      result.hours_saved,
    ]) {
      expect(Number.isFinite(value)).toBe(true);
      expect(value).toBe(0);
    }
    expect(result.minutes_per_visit).toBe(30);
    expect(result.assumptions.join(" ")).toContain(
      "Bila kunjungan menyeluruh 0, persentase ditetapkan 0",
    );
  });

  test("mengubah asumsi menit mengubah estimasi jam secara linear", () => {
    const { children, dataset } = knownScenario();
    const capacityQueue = queueFor(dataset, 2);
    const base = buildEfficiencySummary({
      period: PERIOD,
      capacityQueue,
      children,
      minutesPerVisit: 15,
    });
    expect(base.targeted_hours).toBe(1);
    expect(base.blanket_hours).toBe(2);
    expect(base.hours_saved).toBe(1);

    for (const minutes of [10, 20, 30, 45, 60]) {
      const result = buildEfficiencySummary({
        period: PERIOD,
        capacityQueue,
        children,
        minutesPerVisit: minutes,
      });
      expect(result.minutes_per_visit).toBe(minutes);
      expect(result.targeted_hours).toBeCloseTo((4 * minutes) / 60, 10);
      expect(result.blanket_hours).toBeCloseTo((8 * minutes) / 60, 10);
      expect(result.hours_saved).toBeCloseTo((4 * minutes) / 60, 10);
      expect(result.targeted_hours).toBeCloseTo(
        base.targeted_hours * (minutes / 15),
        10,
      );
      expect(result.savings_percent).toBe(50);
    }
  });

  test("kontrak memuat seluruh asumsi dengan label simulasi, tanpa PII dan long dash", () => {
    const { children, dataset } = knownScenario();
    children[0].child_alias = "BAL-101";
    const result = buildEfficiencySummary({
      period: PERIOD,
      capacityQueue: queueFor(dataset, 2),
      children,
    });
    const serialized = JSON.stringify(result);
    expect(result.simulation_label).toContain("Estimasi simulasi");
    expect(result.simulation_label).toContain(
      "bukan dampak terukur di lapangan",
    );
    expect(result.blanket_definition).toContain("balita aktif terdaftar");
    expect(result.blanket_definition).toContain(
      "tanpa memilih berdasarkan flag",
    );
    expect(result.assumptions.join(" ")).toContain("30 menit per kunjungan");
    expect(result.assumptions.join(" ")).toContain("data demo sintetis");
    expect(serialized).not.toContain("—");
    expect(serialized).not.toContain("–");
    expect(serialized).not.toContain("Nama Rahasia");
    expect(serialized).not.toContain("628111000532");
  });

  test("asumsi efisiensi netral terhadap keputusan dan bebas kode mentah", () => {
    const { children, dataset } = knownScenario();
    const result = buildEfficiencySummary({
      period: PERIOD,
      capacityQueue: queueFor(dataset, 2),
      children,
    });
    const text = result.assumptions.join(" ");
    expect(text).toContain("hasil pindai terakhir");
    expect(text).toContain("pengaturan pindaian bidan");
    expect(text).not.toContain("menunggu persetujuan bidan");
    expect(text).not.toMatch(/scan_config|minutesPerVisit|—|–/);
  });

  test("input tidak konsisten atau asumsi menit tidak valid ditolak dengan pesan jelas", () => {
    const { children, dataset } = knownScenario();
    const capacityQueue = queueFor(dataset, 2);
    for (const invalid of [0, -10, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() =>
        buildEfficiencySummary({
          period: PERIOD,
          capacityQueue,
          children,
          minutesPerVisit: invalid,
        }),
      ).toThrow("menit per kunjungan harus bilangan positif");
    }
    const tooFewChildren: ChildInput[] = [];
    expect(() =>
      buildEfficiencySummary({
        period: PERIOD,
        capacityQueue,
        children: tooFewChildren,
      }),
    ).toThrow("capacity_queue tidak konsisten dengan register");
  });
});
