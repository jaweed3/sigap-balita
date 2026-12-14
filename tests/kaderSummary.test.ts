import { describe, expect, test } from "bun:test";
import {
  canStartKaderTask,
  isValidPromisedDate,
  kaderStatusGroup,
  outcomeAsksAbsenceReason,
  outcomeAsksPromisedDate,
  outcomeRequiresNotes,
  summarizeKaderTasks,
  taskStatusForOutcome,
  taskTiming,
} from "../src/shared/kaderSummary";

const task = (
  id: string,
  status: string,
  rt_rw: string,
  priority_score = 10,
) => ({
  id,
  status,
  rt_rw,
  priority_score,
  child_name: `Anak ${id}`,
  mother_name: `Ibu ${id}`,
});

describe("kaderStatusGroup", () => {
  test("RESCHEDULED dan ESCALATED bukan selesai", () => {
    expect(kaderStatusGroup("ASSIGNED")).toBe("actionable");
    expect(kaderStatusGroup("IN_PROGRESS")).toBe("actionable");
    expect(kaderStatusGroup("RESCHEDULED")).toBe("rescheduled");
    expect(kaderStatusGroup("ESCALATED")).toBe("escalated");
    expect(kaderStatusGroup("COMPLETED")).toBe("done");
    expect(kaderStatusGroup("CLOSED")).toBe("done");
    expect(kaderStatusGroup("PENDING_MIDWIFE_APPROVAL")).toBe("other");
  });
});

describe("canStartKaderTask", () => {
  test("hanya ASSIGNED dan RESCHEDULED yang bisa dimulai", () => {
    expect(canStartKaderTask("ASSIGNED")).toBe(true);
    expect(canStartKaderTask("RESCHEDULED")).toBe(true);
    expect(canStartKaderTask("IN_PROGRESS")).toBe(false);
    expect(canStartKaderTask("COMPLETED")).toBe(false);
    expect(canStartKaderTask("ESCALATED")).toBe(false);
    expect(canStartKaderTask("CLOSED")).toBe(false);
  });
});

describe("outcomeRequiresNotes", () => {
  test("hasil sulit wajib catatan, hasil biasa opsional", () => {
    for (const c of [
      "DANGER_SIGN",
      "REFUSED",
      "MOVED",
      "CHILD_SICK",
    ] as const) {
      expect(outcomeRequiresNotes(c)).toBe(true);
    }
    expect(outcomeRequiresNotes("VISITED_BRING_CHILD")).toBe(false);
    expect(outcomeRequiresNotes("HOUSE_EMPTY")).toBe(false);
    expect(outcomeRequiresNotes("RESCHEDULE_PARENT_CHOICE")).toBe(false);
  });
});

describe("taskStatusForOutcome", () => {
  test("tanda bahaya eskalasi, gagal ditemui jadwal ulang, sisanya selesai", () => {
    expect(taskStatusForOutcome("DANGER_SIGN")).toBe("ESCALATED");
    for (const c of ["HOUSE_EMPTY", "CHILD_SICK", "REFUSED"] as const) {
      expect(taskStatusForOutcome(c)).toBe("RESCHEDULED");
    }
    for (const c of [
      "VISITED_BRING_CHILD",
      "VISITED_IMMUNIZATION_SCHEDULE",
      "MOVED",
      "RESCHEDULE_PARENT_CHOICE",
    ] as const) {
      expect(taskStatusForOutcome(c)).toBe("COMPLETED");
    }
  });
});

describe("alasan absen & tanggal janji", () => {
  test("hanya outcome ditemui/jadwal-ulang yang menanyakan alasan absen", () => {
    expect(outcomeAsksAbsenceReason("VISITED_BRING_CHILD")).toBe(true);
    expect(outcomeAsksAbsenceReason("VISITED_IMMUNIZATION_SCHEDULE")).toBe(
      true,
    );
    expect(outcomeAsksAbsenceReason("RESCHEDULE_PARENT_CHOICE")).toBe(true);
    expect(outcomeAsksAbsenceReason("HOUSE_EMPTY")).toBe(false);
    expect(outcomeAsksAbsenceReason("DANGER_SIGN")).toBe(false);
  });

  test("tanggal janji ditanyakan untuk janji datang/imunisasi/kunjungan ulang", () => {
    for (const c of [
      "VISITED_BRING_CHILD",
      "VISITED_IMMUNIZATION_SCHEDULE",
      "RESCHEDULE_PARENT_CHOICE",
      "CHILD_SICK",
      "HOUSE_EMPTY",
    ] as const) {
      expect(outcomeAsksPromisedDate(c)).toBe(true);
    }
    expect(outcomeAsksPromisedDate("DANGER_SIGN")).toBe(false);
    expect(outcomeAsksPromisedDate("MOVED")).toBe(false);
    expect(outcomeAsksPromisedDate("REFUSED")).toBe(false);
  });

  test("validasi tanggal janji: nyata, tidak lampau, <=90 hari", () => {
    expect(isValidPromisedDate("2026-12-12", "2026-12-12")).toBe(true);
    expect(isValidPromisedDate("2027-03-12", "2026-12-12")).toBe(true);
    expect(isValidPromisedDate("2027-03-13", "2026-12-12")).toBe(false);
    expect(isValidPromisedDate("2026-12-11", "2026-12-12")).toBe(false);
    expect(isValidPromisedDate("2026-02-30", "2026-12-12")).toBe(false);
    expect(isValidPromisedDate("besok", "2026-12-12")).toBe(false);
    expect(isValidPromisedDate("", "2026-12-12")).toBe(false);
  });
});

describe("taskTiming", () => {
  test("lewat janji terdeteksi walau tugas baru dikirim", () => {
    const t = taskTiming(
      {
        status: "RESCHEDULED",
        assigned_at: "2026-12-11T08:00:00Z",
        promised_date: "2026-12-10",
      },
      "2026-12-12",
    );
    expect(t.promisePassed).toBe(true);
    expect(t.isOverdue).toBe(true);
    expect(t.overdueDays).toBe(2);
  });

  test("terbuka 7 hari tanpa janji = overdue; selesai tidak pernah overdue", () => {
    expect(
      taskTiming(
        { status: "ASSIGNED", assigned_at: "2026-12-05T08:00:00Z" },
        "2026-12-12",
      ).isOverdue,
    ).toBe(true);
    expect(
      taskTiming(
        { status: "ASSIGNED", assigned_at: "2026-12-06T08:00:00Z" },
        "2026-12-12",
      ).isOverdue,
    ).toBe(false);
    expect(
      taskTiming(
        { status: "COMPLETED", assigned_at: "2026-11-01T08:00:00Z" },
        "2026-12-12",
      ).isOverdue,
    ).toBe(false);
  });
});

describe("summarizeKaderTasks", () => {
  test("hitungan memisahkan todo/rescheduled/escalated/done dan per RT", () => {
    const tasks = [
      task("1", "ASSIGNED", "RT 01/RW 05", 50),
      task("2", "IN_PROGRESS", "RT 01/RW 05", 40),
      task("3", "RESCHEDULED", "RT 02/RW 05", 45),
      task("4", "ESCALATED", "RT 02/RW 05", 90),
      task("5", "COMPLETED", "RT 01/RW 05", 99),
      task("6", "CLOSED", "RT 03/RW 05", 1),
    ];
    const s = summarizeKaderTasks(tasks, [
      "RT 01/RW 05",
      "RT 02/RW 05",
      "RT 04/RW 05",
    ]);
    expect(s.counts).toEqual({
      total: 6,
      todo: 1,
      in_progress: 1,
      rescheduled: 1,
      escalated: 1,
      done: 2,
      overdue: 0,
    });
    expect(s.by_rt.find((r) => r.rt_rw === "RT 01/RW 05")).toMatchObject({
      total: 3,
      todo: 2,
      done: 1,
    });
    expect(s.by_rt.find((r) => r.rt_rw === "RT 04/RW 05")?.total).toBe(0);
    // prioritas teratas hanya yang bisa dikerjakan (bukan escalated/done meski skor tinggi)
    expect(s.top_priorities.map((t) => t.id)).toEqual(["1", "3", "2"]);
  });

  test("overdue: lewat janji atau terbuka >=7 hari, per RT ikut terhitung", () => {
    const s = summarizeKaderTasks(
      [
        {
          ...task("1", "ASSIGNED", "RT 01/RW 05"),
          assigned_at: "2026-12-01T08:00:00Z",
        },
        {
          ...task("2", "RESCHEDULED", "RT 01/RW 05"),
          promised_date: "2026-12-10",
          assigned_at: "2026-12-11T08:00:00Z",
        },
        {
          ...task("3", "ASSIGNED", "RT 01/RW 05"),
          assigned_at: "2026-12-11T08:00:00Z",
        },
        {
          ...task("4", "COMPLETED", "RT 01/RW 05"),
          assigned_at: "2026-11-01T08:00:00Z",
        },
      ],
      [],
      "2026-12-12",
    );
    expect(s.counts.overdue).toBe(2);
    expect(s.by_rt[0].overdue).toBe(2);
  });

  test("daftar kosong tetap menghasilkan RT wilayah dari penugasan", () => {
    const s = summarizeKaderTasks([], ["RT 01/RW 05"]);
    expect(s.counts.total).toBe(0);
    expect(s.by_rt).toEqual([
      expect.objectContaining({ rt_rw: "RT 01/RW 05", total: 0 }),
    ]);
    expect(s.top_priorities).toEqual([]);
  });
});
