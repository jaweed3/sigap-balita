import { describe, expect, test } from "bun:test";
import { classifyParentReply } from "../src/server/domain/parentReply";
import {
  buildMotherReply,
  buildNotRegisteredReply,
  buildSelectChildReply,
  type MotherBotContext,
} from "../src/server/domain/parentBot";
import { describeToolCall } from "../src/server/domain/agentTrace";

describe("classifyParentReply — intent bot ibu", () => {
  test("tanda bahaya selalu menang atas pertanyaan terjadwal", () => {
    expect(
      classifyParentReply("Bu anak saya demam tinggi dan beratnya turun")
        .intent,
    ).toBe("DANGER_SIGN");
  });

  test("pertanyaan jadwal posyandu bukan minta jadwal ulang", () => {
    const r = classifyParentReply("posyandu besok jam berapa ya?");
    expect(r.intent).toBe("CHECK_SCHEDULE");
    expect(r.replyCode).toBe("TANYA_JADWAL");
  });

  test("tanya imunisasi & berat dikenali", () => {
    expect(
      classifyParentReply("imunisasi anak saya apa saja yang belum?").intent,
    ).toBe("CHECK_IMMUNIZATION");
    expect(classifyParentReply("berat anak saya berapa sekarang?").intent).toBe(
      "CHECK_WEIGHT",
    );
  });

  test("jadwal ulang, sapaan, dan menu tetap dikenali", () => {
    expect(classifyParentReply("besok tidak bisa, sedang kerja").intent).toBe(
      "RESCHEDULE",
    );
    expect(classifyParentReply("halo bu").intent).toBe("GREETING");
    expect(classifyParentReply("bantuan").intent).toBe("HELP");
    expect(classifyParentReply("terima kasih ya").intent).toBe("UNKNOWN");
  });
});

const baseCtx: MotherBotContext = {
  motherName: "Sari",
  childAlias: "Aisyah",
  kaderName: "Kader Sari",
  bidanName: "Bidan Ratna",
  posyanduName: "Posyandu Melati",
  scheduleLabel: "Sabtu pertama tiap bulan pukul 08.00–11.00",
  latestWeightKg: 9.4,
  latestMeasuredDate: "2026-11-06",
  immunizations: [
    { antigen: "BCG", dose_status: "GIVEN", due_date: null },
    { antigen: "DPT-HB-Hib 2", dose_status: "DUE", due_date: "2026-12-03" },
    { antigen: "Campak", dose_status: "MISSED", due_date: "2026-10-01" },
  ],
};

describe("buildMotherReply — jawaban bot dari data nyata", () => {
  test("konfirmasi kunjungan menyebut ibu, anak, dan kader", () => {
    const r = buildMotherReply("VISIT_OK", baseCtx);
    expect(r.text).toContain("Bu Sari");
    expect(r.text).toContain("Aisyah");
    expect(r.text).toContain("Kader Sari");
  });

  test("tanda bahaya mengarahkan segera ke puskesmas/IGD dan bidan", () => {
    const r = buildMotherReply("DANGER_SIGN", baseCtx);
    expect(r.text).toContain("puskesmas atau IGD");
    expect(r.text).toContain("Bidan Ratna");
  });

  test("imunisasi: due & missed ditampilkan, given dihitung", () => {
    const r = buildMotherReply("CHECK_IMMUNIZATION", baseCtx);
    expect(r.text).toContain("1 sudah diberikan");
    expect(r.text).toContain("DPT-HB-Hib 2");
    expect(r.text).toContain("2026-12-03");
    expect(r.text).toContain("Terlewat: Campak");
  });

  test("imunisasi lengkap & berat tanpa data ditangani", () => {
    const full = buildMotherReply("CHECK_IMMUNIZATION", {
      ...baseCtx,
      immunizations: [{ antigen: "BCG", dose_status: "GIVEN", due_date: null }],
    });
    expect(full.text).toContain("Tidak ada imunisasi yang tertunda");
    const noWeight = buildMotherReply("CHECK_WEIGHT", {
      ...baseCtx,
      latestWeightKg: null,
      latestMeasuredDate: null,
    });
    expect(noWeight.text).toContain("Belum ada catatan timbang");
  });

  test("berat & jadwal memakai data yang diberikan", () => {
    expect(buildMotherReply("CHECK_WEIGHT", baseCtx).text).toContain("9.4 kg");
    expect(buildMotherReply("CHECK_SCHEDULE", baseCtx).text).toContain(
      "Sabtu pertama",
    );
    expect(
      buildMotherReply("CHECK_SCHEDULE", { ...baseCtx, scheduleLabel: null })
        .text,
    ).toContain("tiap bulan");
  });

  test("teks bebas diteruskan ke manusia, bukan dijawab karangan", () => {
    expect(buildMotherReply("UNKNOWN", baseCtx).text).toContain(
      "teruskan ke Bidan/Kader",
    );
    expect(
      buildSelectChildReply({
        motherName: "Sari",
        childAliases: ["Aisyah", "Bima"],
      }).text,
    ).toContain("2. Bima");
    expect(buildNotRegisteredReply("Posyandu Melati").templateCode).toBe(
      "PARENT_REPLY_NOT_REGISTERED",
    );
  });
});

describe("describeToolCall — langkah agen LLM", () => {
  test("compute_skn & llm_orchestration punya penjelasan manusiawi", () => {
    const skn = describeToolCall(
      "compute_skn",
      { S: 48, K: 32, D: 45, N: 42 },
      { taskCount: 0, referralPending: 0 },
    );
    expect(skn.title).toContain("SKDN");
    expect(skn.facts.map((f) => f.value)).toContain(48);
    const llm = describeToolCall(
      "llm_orchestration",
      { model: "gpt-4o-mini", iterations: 2 },
      { taskCount: 0, referralPending: 0 },
    );
    expect(llm.title).toContain("Model bahasa");
    expect(llm.description).toContain("persetujuan bidan");
  });
});
