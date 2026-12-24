import { describe, expect, test } from "bun:test";
import { sfxEnabledFromValue } from "../src/client/lib/sfx";
import { onboardingKey } from "../src/client/lib/useOnboarding";

describe("suara default mati & onboarding per pengguna (UNIDA-519)", () => {
  test("hanya pilihan eksplisit menyalakan suara", () => {
    expect(sfxEnabledFromValue(null)).toBe(false);
    expect(sfxEnabledFromValue("0")).toBe(false);
    expect(sfxEnabledFromValue("1")).toBe(true);
  });
  test("kunci onboarding berbeda per pengguna", () => {
    expect(onboardingKey("sigap_onboarded_kader_v4", "u1")).not.toBe(
      onboardingKey("sigap_onboarded_kader_v4", "u2"),
    );
    expect(onboardingKey("base", null)).toBe("base");
  });
});
