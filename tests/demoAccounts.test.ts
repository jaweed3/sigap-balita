import { describe, expect, test } from "bun:test";
import {
  demoAccountDesc,
  demoAccountInitial,
  demoAccountLabel,
  type DemoAccount,
} from "../src/client/lib/demoAccounts";

const bidan: DemoAccount = {
  username: "bidan",
  display_name: "Bidan Penanggung Jawab",
  role: "BIDAN",
  rt_rw: null,
};
const sari: DemoAccount = {
  username: "kader1",
  display_name: "Kader Sari",
  role: "KADER",
  rt_rw: "RT 01/RW 05",
};

describe("label pemilih peran Login Demo", () => {
  test("bidan diringkas menjadi Bidan, kader memakai nama", () => {
    expect(demoAccountLabel(bidan)).toBe("Bidan");
    expect(demoAccountLabel(sari)).toBe("Kader Sari");
  });

  test("inisial avatar memakai nama orang untuk kader", () => {
    expect(demoAccountInitial(bidan)).toBe("B");
    expect(demoAccountInitial(sari)).toBe("S");
    expect(demoAccountInitial({ ...sari, display_name: "Kader Rina" })).toBe(
      "R",
    );
  });

  test("keterangan peran mengikuti role dan RT", () => {
    expect(demoAccountDesc(bidan)).toBe("Penanggung jawab posyandu");
    expect(demoAccountDesc(sari)).toBe("Kader · RT 01/RW 05");
    expect(demoAccountDesc({ ...sari, rt_rw: null })).toBe("Kader posyandu");
  });
});
