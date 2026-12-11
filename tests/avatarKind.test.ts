import { describe, expect, test } from "bun:test";
import { avatarKindFor } from "../src/client/lib/avatarKind";

describe("avatarKindFor (issue #10)", () => {
  test("sex dari data menentukan gender avatar", () => {
    expect(avatarKindFor({ sex: "P", child_alias: "BAL-001" })).toBe("female1");
    expect(avatarKindFor({ sex: "P", child_alias: "BAL-002" })).toBe("female2");
    expect(avatarKindFor({ sex: "L", child_alias: "BAL-001" })).toBe("male1");
    expect(avatarKindFor({ sex: "L", child_alias: "BAL-010" })).toBe("male2");
  });

  test("bentuk teks panjang & huruf kecil tetap dikenali", () => {
    expect(avatarKindFor({ sex: "Perempuan", child_alias: "BAL-003" })).toBe(
      "female1",
    );
    expect(avatarKindFor({ sex: "laki-laki", child_alias: "BAL-003" })).toBe(
      "male1",
    );
    expect(avatarKindFor({ sex: "p", child_alias: "BAL-004" })).toBe("female2");
  });

  test("sex kosong/tidak dikenal → neutral, bukan default laki-laki", () => {
    expect(avatarKindFor({ sex: null, child_alias: "BAL-001" })).toBe(
      "neutral",
    );
    expect(avatarKindFor({ sex: "", child_alias: "BAL-001" })).toBe("neutral");
    expect(avatarKindFor({ sex: "?", child_alias: "BAL-001" })).toBe("neutral");
    expect(avatarKindFor({})).toBe("neutral");
  });
});
