import { describe, expect, test } from "bun:test";
import {
  parseSidebarCollapsed,
  serializeSidebarCollapsed,
  sidebarPreferenceKey,
} from "../src/client/lib/sidebarPreference";

describe("preferensi sidebar (UNIDA-502)", () => {
  test("default terbuka bila belum ada preferensi", () => {
    expect(parseSidebarCollapsed(null)).toBe(false);
    expect(parseSidebarCollapsed("")).toBe(false);
    expect(parseSidebarCollapsed("korup")).toBe(false);
    expect(parseSidebarCollapsed("0")).toBe(false);
  });

  test("hanya pilihan eksplisit yang melipat, dan round-trip", () => {
    expect(parseSidebarCollapsed("1")).toBe(true);
    expect(parseSidebarCollapsed(serializeSidebarCollapsed(true))).toBe(true);
    expect(parseSidebarCollapsed(serializeSidebarCollapsed(false))).toBe(false);
  });

  test("kunci terpisah per peran", () => {
    expect(sidebarPreferenceKey("BIDAN")).not.toBe(
      sidebarPreferenceKey("KADER"),
    );
  });
});
