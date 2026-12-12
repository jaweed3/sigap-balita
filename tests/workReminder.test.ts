import { describe, expect, test } from "bun:test";
import {
  isWorkReminderDue,
  localDayKey,
  WORK_LIMIT_MS,
  workStartStorageKey,
} from "../src/client/lib/workReminder";

describe("localDayKey/workStartStorageKey", () => {
  test("kunci per hari lokal", () => {
    expect(localDayKey(new Date(2026, 11, 12, 9, 30))).toBe("2026-12-12");
    expect(workStartStorageKey(new Date(2026, 11, 12))).toContain("2026-12-12");
  });
});

describe("isWorkReminderDue", () => {
  const start = new Date(2026, 11, 12, 7, 0).getTime();

  test("baru jatuh tempo setelah 8 jam", () => {
    expect(isWorkReminderDue(start, null, start + WORK_LIMIT_MS - 1)).toBe(
      false,
    );
    expect(isWorkReminderDue(start, null, start + WORK_LIMIT_MS)).toBe(true);
  });

  test("snooze menahan sampai lewat, lalu muncul lagi", () => {
    const snoozeUntil = start + WORK_LIMIT_MS + 30 * 60 * 1000;
    expect(isWorkReminderDue(start, snoozeUntil, start + WORK_LIMIT_MS)).toBe(
      false,
    );
    expect(isWorkReminderDue(start, snoozeUntil, snoozeUntil)).toBe(true);
  });

  test("tanpa jam mulai tidak pernah jatuh tempo", () => {
    expect(isWorkReminderDue(null, null, start + WORK_LIMIT_MS)).toBe(false);
    expect(isWorkReminderDue(undefined, null, Date.now())).toBe(false);
  });
});
