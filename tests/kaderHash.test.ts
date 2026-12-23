import { describe, expect, test } from "bun:test";
import {
  kaderHashFor,
  parseKaderHash,
} from "../src/client/views/kaderView/useKaderHashPage";

describe("hash routing kader (UNIDA-517)", () => {
  test("halaman dikenal terbaca, asing jatuh ke hari ini", () => {
    expect(parseKaderHash("#/kader/wilayah")).toBe("wilayah");
    expect(parseKaderHash("#/kader/riwayat")).toBe("riwayat");
    expect(parseKaderHash("#/visits")).toBe("hari");
    expect(parseKaderHash("")).toBe("hari");
    expect(kaderHashFor("pengaturan")).toBe("#/kader/pengaturan");
  });
});
