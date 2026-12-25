import { describe, expect, test } from "bun:test";
import { detectAskIntent } from "@server/modules/agent/domain/agentAsk";

const NAMES = ["Citra Nabila", "Aisyah Sari", "Bima Pratama", "Damar Wijaya"];

describe("detectAskIntent (Tanya ke Melati)", () => {
  test("SKDN", () => {
    expect(detectAskIntent("SKDN bulan ini berapa?", NAMES).intent).toBe(
      "skdn",
    );
    expect(detectAskIntent("tampilkan skdn", NAMES).intent).toBe("skdn");
  });

  test("daftar anak perlu kunjungan", () => {
    expect(
      detectAskIntent("Siapa anak yang perlu dikunjungi bulan ini?", NAMES)
        .intent,
    ).toBe("visit-list");
    expect(
      detectAskIntent("anak mana yang perlu perhatian?", NAMES).intent,
    ).toBe("visit-list");
  });

  test("imunisasi tertinggal (tanpa nama anak)", () => {
    expect(
      detectAskIntent("Imunisasi apa saja yang tertinggal?", NAMES).intent,
    ).toBe("immunization");
    expect(detectAskIntent("vaksin siapa yang belum?", NAMES).intent).toBe(
      "immunization",
    );
  });

  test("tugas saya (kader) → daftar kunjungan miliknya", () => {
    expect(detectAskIntent("tugas saya hari ini apa?", NAMES).intent).toBe(
      "visit-list",
    );
    expect(detectAskIntent("jadwal ulang siapa saja?", NAMES).intent).toBe(
      "visit-list",
    );
  });

  test("beban kader & cakupan RT", () => {
    expect(detectAskIntent("beban tugas tiap kader?", NAMES).intent).toBe(
      "kader-workload",
    );
    expect(detectAskIntent("cakupan per RT bagaimana?", NAMES).intent).toBe(
      "coverage",
    );
  });

  test("pertanyaan tentang satu anak (nama penuh & nama depan)", () => {
    const full = detectAskIntent("Berat Citra Nabila terakhir berapa?", NAMES);
    expect(full.intent).toBe("child");
    expect(full.childName).toBe("Citra Nabila");

    const first = detectAskIntent("bagaimana kabar bima?", NAMES);
    expect(first.intent).toBe("child");
    expect(first.childName).toBe("Bima Pratama");
  });

  test("nama anak menang atas intent generik vaksin", () => {
    const r = detectAskIntent("vaksin Citra Nabila sudah lengkap?", NAMES);
    expect(r.intent).toBe("child");
    expect(r.childName).toBe("Citra Nabila");
  });

  test("case-insensitive & sapaan bantuan", () => {
    expect(detectAskIntent("SKDN BULAN INI", NAMES).intent).toBe("skdn");
    expect(detectAskIntent("halo melati", NAMES).intent).toBe("help");
    expect(detectAskIntent("bisa apa saja?", NAMES).intent).toBe("help");
  });

  test("fallback untuk pertanyaan di luar data", () => {
    expect(detectAskIntent("cuaca besok bagaimana?", NAMES).intent).toBe(
      "fallback",
    );
    expect(detectAskIntent("", NAMES).intent).toBe("fallback");
    expect(detectAskIntent("   ", NAMES).intent).toBe("fallback");
  });

  test("nama pendek <3 huruf tidak memicu intent anak", () => {
    const r = detectAskIntent("anak perlu dikunjungi siapa?", [
      "Al Bo",
      "Citra Nabila",
    ]);
    expect(r.intent).toBe("visit-list");
  });
});
