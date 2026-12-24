import { describe, expect, test } from "bun:test";
import {
  parentChildDisplayName,
  resolvePhoneCandidates,
  taskChildBelongsToPhone,
} from "@server/modules/messages/domain/parentReply";
import {
  buildIdentityAmbiguousReply,
  buildMotherReply,
  buildSelectChildReply,
  type MotherBotContext,
} from "@server/modules/messages/domain/parentBot";
import { baseCtx } from "./helpers/parentBotContext";

describe("identitas pengirim & nama anak (anti-bocor, anti-alias)", () => {
  const idaPhone = "6281234567890";
  const aniPhone = "6289876543210";
  const adit = {
    id: "c-adit",
    posyandu_id: "p1",
    child_alias: "BAL-001",
    child_name: "Adit",
    mother_name: "Ida",
    mother_phone: idaPhone,
    status: "ACTIVE",
  };
  const dimasAni = {
    ...adit,
    id: "c-dimas",
    child_alias: "BAL-002",
    child_name: "Dimas",
    mother_name: "Ani",
    mother_phone: aniPhone,
  };

  test("jawaban memakai nama anak ibu itu sendiri, bukan BAL-001", () => {
    expect(parentChildDisplayName(adit)).toBe("Adit");
    const ctx: MotherBotContext = {
      ...baseCtx,
      motherName: "Ida",
      childName: "Adit",
      childAlias: "BAL-001",
    };
    for (const intent of [
      "VISIT_OK",
      "CHECK_WEIGHT",
      "CHECK_STATUS",
      "CHECK_IMMUNIZATION",
    ] as const) {
      const text = buildMotherReply(intent, ctx).text;
      expect(text).toContain("Adit");
      expect(text).not.toContain("BAL-001");
    }
    const pick = buildSelectChildReply({
      motherName: "Ida",
      childNames: [parentChildDisplayName(adit)],
    }).text;
    expect(pick).toContain("1. Adit");
    expect(pick).not.toContain("BAL-001");
  });

  test("task anak ibu lain ditolak untuk nomor Bu Ida (dan sebaliknya)", () => {
    expect(taskChildBelongsToPhone(dimasAni, idaPhone)).toBe(false);
    expect(taskChildBelongsToPhone(dimasAni, aniPhone)).toBe(true);
    expect(taskChildBelongsToPhone(adit, "0812-3456-7890")).toBe(true);
    expect(taskChildBelongsToPhone(adit, null)).toBe(true);
  });

  test("satu nomor untuk dua ibu / dua posyandu = ambigu (fail-closed)", () => {
    const sharedPhone = resolvePhoneCandidates({
      posyanduId: "p1",
      byPhone: [adit, { ...dimasAni, mother_phone: idaPhone }],
    });
    expect(sharedPhone.ambiguous).toBe(true);

    const scoped = resolvePhoneCandidates({
      posyanduId: "p1",
      byPhone: [
        adit,
        { ...adit, id: "c-adit2", child_name: "Bima" },
        { ...adit, id: "c-p2", posyandu_id: "p2", child_name: "Citra" },
      ],
    });
    expect(scoped.ambiguous).toBe(false);
    expect(scoped.candidates.map((c) => c.id)).toEqual(["c-adit", "c-adit2"]);
    expect(scoped.posyanduId).toBe("p1");

    const unscoped = resolvePhoneCandidates({
      byPhone: [adit, { ...adit, id: "c-p2", posyandu_id: "p2" }],
    });
    expect(unscoped.ambiguous).toBe(true);
    expect(unscoped.posyanduId).toBeNull();

    const inactive = resolvePhoneCandidates({
      posyanduId: "p1",
      byPhone: [adit, { ...adit, id: "c-moved", status: "MOVED" }],
    });
    expect(inactive.candidates.map((c) => c.id)).toEqual(["c-adit"]);
  });

  test("balasan ambigu tidak membocorkan nama/alias anak mana pun", () => {
    const msg = buildIdentityAmbiguousReply("Posyandu Melati");
    expect(msg.templateCode).toBe("PARENT_REPLY_IDENTITY_AMBIGUOUS");
    expect(msg.text).toContain("lebih dari satu data ibu/balita");
    expect(msg.text).not.toContain("Adit");
    expect(msg.text).not.toContain("Dimas");
    expect(msg.text).not.toContain("BAL-");
  });
});

describe("data tidak wajar tidak dibacakan ngasal", () => {
  test("umur 136 tahun / BB 120 kg / TB 250 cm ditahan, bukan diecho", () => {
    const ctx: MotherBotContext = {
      ...baseCtx,
      dateOfBirth: "1890-01-01",
      latestWeightKg: 120,
      latestHeightCm: 250,
      previousWeightKg: 9.1,
      previousMeasuredDate: "2026-10-06",
      immunizations: [
        { antigen: "Campak", dose_status: "MISSED", due_date: "9999-99-99" },
      ],
    };
    for (const intent of ["CHECK_WEIGHT", "CHECK_STATUS"] as const) {
      const text = buildMotherReply(intent, ctx).text;
      expect(text).toContain("tidak terbaca dengan wajar");
      expect(text).not.toContain("120");
      expect(text).not.toContain("250");
      expect(text).not.toContain("1890");
      expect(text).not.toContain("selisih");
    }
    const imm = buildMotherReply("CHECK_IMMUNIZATION", ctx).text;
    expect(imm).toContain("tidak wajar");
    expect(imm).not.toContain("9999-99-99");
  });

  test("BB wajar tapi umur record mustahil tetap ditahan; selisih raksasa dibuang", () => {
    const oldRecord = buildMotherReply("CHECK_STATUS", {
      ...baseCtx,
      dateOfBirth: "1890-01-01",
    }).text;
    expect(oldRecord).toContain("tidak terbaca dengan wajar");

    const hugeDelta = buildMotherReply("CHECK_WEIGHT", {
      ...baseCtx,
      previousWeightKg: 120,
    }).text;
    expect(hugeDelta).toContain("9.4 kg");
    expect(hugeDelta).not.toContain("120");
    expect(hugeDelta).not.toContain("selisih");
  });
});
