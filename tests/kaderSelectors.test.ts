import { describe, expect, test } from "bun:test";
import {
  filterKaderTasks,
  groupTasksByRt,
  kaderStatusMatches,
  uniqueRtList,
} from "@client/features/kader/shared/selectors";

const tasks = [
  {
    id: "1",
    status: "ASSIGNED",
    rt_rw: "RT 02/RW 05",
    child_name: "Aisyah",
    mother_name: "Sari",
    dasawisma: "D1",
  },
  {
    id: "2",
    status: "RESCHEDULED",
    rt_rw: "RT 01/RW 05",
    child_name: "Bima",
    mother_name: "Dewi",
    dasawisma: null,
  },
  {
    id: "3",
    status: "COMPLETED",
    rt_rw: "RT 01/RW 05",
    child_name: "Citra",
    mother_name: "Ani",
    dasawisma: null,
  },
  {
    id: "4",
    status: "ESCALATED",
    rt_rw: "RT 02/RW 05",
    child_name: "Dimas",
    mother_name: "Rina",
    dasawisma: "D2",
  },
];

describe("kaderStatusMatches", () => {
  test("filter actionable tidak menelan rescheduled/escalated/done", () => {
    expect(kaderStatusMatches("ASSIGNED", "actionable")).toBe(true);
    expect(kaderStatusMatches("IN_PROGRESS", "actionable")).toBe(true);
    expect(kaderStatusMatches("RESCHEDULED", "actionable")).toBe(false);
    expect(kaderStatusMatches("RESCHEDULED", "rescheduled")).toBe(true);
    expect(kaderStatusMatches("COMPLETED", "done")).toBe(true);
    expect(kaderStatusMatches("ESCALATED", "done")).toBe(false);
  });
});

describe("filterKaderTasks", () => {
  test("cari nama ibu/anak/dasawisma + filter RT + status bekerja bersamaan", () => {
    expect(filterKaderTasks(tasks, { q: "sari" }).map((t) => t.id)).toEqual([
      "1",
    ]);
    expect(filterKaderTasks(tasks, { q: "D2" }).map((t) => t.id)).toEqual([
      "4",
    ]);
    expect(
      filterKaderTasks(tasks, { rt: "RT 01/RW 05" }).map((t) => t.id),
    ).toEqual(["2", "3"]);
    expect(
      filterKaderTasks(tasks, { rt: "RT 01/RW 05", status: "rescheduled" }).map(
        (t) => t.id,
      ),
    ).toEqual(["2"]);
    expect(
      filterKaderTasks(tasks, { status: "actionable" }).map((t) => t.id),
    ).toEqual(["1"]);
    expect(filterKaderTasks(tasks, {}).length).toBe(4);
  });

  test("filter overdue hanya tugas lewat janji / terbuka >=7 hari", () => {
    const timed = [
      { ...tasks[0], assigned_at: "2026-12-01T08:00:00Z" },
      {
        ...tasks[1],
        promised_date: "2026-12-20",
        assigned_at: "2026-12-11T08:00:00Z",
      },
      { ...tasks[2], assigned_at: "2026-11-01T08:00:00Z" },
    ];
    expect(
      filterKaderTasks(timed, {
        status: "overdue",
        todayIso: "2026-12-12",
      }).map((t) => t.id),
    ).toEqual(["1"]);
    expect(kaderStatusMatches(timed[0], "overdue", "2026-12-12")).toBe(true);
    expect(kaderStatusMatches("ASSIGNED", "overdue", "2026-12-12")).toBe(false);
  });
});

describe("groupTasksByRt / uniqueRtList", () => {
  test("grup urut RT naik, urutan dalam grup dipertahankan", () => {
    const groups = groupTasksByRt(tasks);
    expect(groups.map((g) => g.rt_rw)).toEqual(["RT 01/RW 05", "RT 02/RW 05"]);
    expect(groups[0].tasks.map((t) => t.id)).toEqual(["2", "3"]);
    expect(uniqueRtList(tasks, ["RT 09/RW 05"])).toEqual([
      "RT 01/RW 05",
      "RT 02/RW 05",
      "RT 09/RW 05",
    ]);
  });
});
