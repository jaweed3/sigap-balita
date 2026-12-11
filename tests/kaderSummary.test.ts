import { describe, expect, test } from "bun:test";
import {
  canStartKaderTask,
  kaderStatusGroup,
  outcomeRequiresNotes,
  summarizeKaderTasks,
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

  test("daftar kosong tetap menghasilkan RT wilayah dari penugasan", () => {
    const s = summarizeKaderTasks([], ["RT 01/RW 05"]);
    expect(s.counts.total).toBe(0);
    expect(s.by_rt).toEqual([
      expect.objectContaining({ rt_rw: "RT 01/RW 05", total: 0 }),
    ]);
    expect(s.top_priorities).toEqual([]);
  });
});
