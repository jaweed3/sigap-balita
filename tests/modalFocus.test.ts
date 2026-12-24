import { describe, expect, test } from "bun:test";
import { nextTrapIndex } from "../src/client/lib/modalFocus";
import { feedbackAutoCloseMs } from "../src/client/lib/feedback";

describe("focus trap modal (UNIDA-503)", () => {
  test("Tab maju dan membungkus ke awal", () => {
    expect(nextTrapIndex(0, 3, false)).toBe(1);
    expect(nextTrapIndex(2, 3, false)).toBe(0);
  });

  test("Shift+Tab mundur dan membungkus ke akhir", () => {
    expect(nextTrapIndex(2, 3, true)).toBe(1);
    expect(nextTrapIndex(0, 3, true)).toBe(2);
  });

  test("fokus di luar daftar masuk ke ujung yang benar", () => {
    expect(nextTrapIndex(-1, 3, false)).toBe(0);
    expect(nextTrapIndex(-1, 3, true)).toBe(2);
  });

  test("tanpa elemen fokusabel tidak ada target", () => {
    expect(nextTrapIndex(-1, 0, false)).toBe(-1);
    expect(nextTrapIndex(0, 0, true)).toBe(-1);
  });
});

describe("popup feedback (UNIDA-503)", () => {
  test("error tidak auto-tutup, sukses auto-tutup", () => {
    expect(feedbackAutoCloseMs("error")).toBeNull();
    expect(feedbackAutoCloseMs("success")).toBe(2600);
  });

  test("override eksplisit menang, termasuk null", () => {
    expect(feedbackAutoCloseMs("error", { error: 9000 })).toBe(9000);
    expect(feedbackAutoCloseMs("success", { success: null })).toBeNull();
    expect(feedbackAutoCloseMs("error", { success: 100 })).toBeNull();
  });
});
