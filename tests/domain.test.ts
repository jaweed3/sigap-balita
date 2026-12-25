import { describe, expect, test } from "bun:test";
import {
  assessMeasurement,
  attentionReasons,
  immunizationCounts,
} from "@server/modules/children/domain/growth";
import {
  nextReferralAction,
  referralSourceLabel,
  referralStepIndex,
  transitionReferral,
} from "@server/modules/referrals/domain/referral";
import { paginate } from "@server/modules/shared/domain/pagination";
import {
  describeToolCall,
  flagBreakdown,
} from "@server/modules/agent/domain/agentTrace";
import {
  jidToPhone,
  normalizePhone,
  phoneToJid,
} from "@server/modules/children/domain/phone";
import { classifyParentReply } from "@server/modules/messages/domain/parentReply";

describe("assessMeasurement (aturan domain, bukan diagnosis)", () => {
  test("naik = oke, tetap = perlu perhatian, turun = bahaya", () => {
    expect(
      assessMeasurement({ weight_kg: 10.2 }, { weight_kg: 10.0 }).tone,
    ).toBe("green");
    expect(
      assessMeasurement({ weight_kg: 10.0 }, { weight_kg: 10.0 }).tone,
    ).toBe("amber");
    expect(
      assessMeasurement({ weight_kg: 9.9 }, { weight_kg: 10.0 }).tone,
    ).toBe("red");
  });

  test("penanda BGM dari sumber selalu bahaya", () => {
    const a = assessMeasurement(
      { weight_kg: 12.7, status_marker_from_source: "BGM" },
      { weight_kg: 12.6 },
    );
    expect(a.tone).toBe("red");
    expect(a.label).toContain("BGM");
  });

  test("penimbangan pertama tidak dinilai trennya", () => {
    const a = assessMeasurement({ weight_kg: 4.2 }, null);
    expect(a.tone).toBe("grey");
    expect(a.delta_kg).toBeNull();
  });
});

describe("attentionReasons + immunizationCounts", () => {
  test("alasan perhatian terisi dari tugas aktif dan imunisasi terlewat", () => {
    const reasons = attentionReasons({
      measurements: [{ weight_kg: 10 }, { weight_kg: 10 }],
      immunizations: [{ dose_status: "MISSED" }, { dose_status: "GIVEN" }],
      hasActiveTask: true,
      hasActiveReferral: false,
    });
    expect(reasons.some((r) => r.includes("tugas kunjungan"))).toBe(true);
    expect(reasons.some((r) => r.includes("tidak naik"))).toBe(true);
    expect(reasons.some((r) => r.includes("1 imunisasi terlewat"))).toBe(true);
    expect(
      immunizationCounts([
        { dose_status: "GIVEN" },
        { dose_status: "MISSED" },
        { dose_status: "DUE" },
      ]),
    ).toMatchObject({ given: 1, missed: 1, due: 1, total: 3 });
  });
});

describe("alur rujukan (domain/referral)", () => {
  test("urutan sah: kandidat → disetujui → terkirim → selesai", () => {
    expect(transitionReferral("PENDING_MIDWIFE_APPROVAL", "APPROVE")).toEqual({
      ok: true,
      to: "APPROVED",
    });
    expect(transitionReferral("APPROVED", "SEND")).toEqual({
      ok: true,
      to: "SENT",
    });
    expect(transitionReferral("SENT", "RESOLVE")).toEqual({
      ok: true,
      to: "RESOLVED",
    });
    expect(transitionReferral("PENDING_MIDWIFE_APPROVAL", "REJECT")).toEqual({
      ok: true,
      to: "REJECTED",
    });
  });

  test("transisi melompat ditolak", () => {
    expect(transitionReferral("PENDING_MIDWIFE_APPROVAL", "SEND").ok).toBe(
      false,
    );
    expect(transitionReferral("APPROVED", "RESOLVE").ok).toBe(false);
    expect(transitionReferral("RESOLVED", "APPROVE").ok).toBe(false);
    expect(transitionReferral("REJECTED", "SEND").ok).toBe(false);
  });

  test("step_index dan next_action untuk stepper UI", () => {
    expect(referralStepIndex("PENDING_MIDWIFE_APPROVAL")).toBe(0);
    expect(referralStepIndex("SENT")).toBe(2);
    expect(referralStepIndex("REJECTED")).toBe(-1);
    expect(nextReferralAction("APPROVED")).toBe("send");
    expect(nextReferralAction("RESOLVED")).toBeNull();
    expect(
      referralSourceLabel({ source_task_id: "t1", reason: "x" }),
    ).toContain("kader");
    expect(
      referralSourceLabel({ source_task_id: null, reason: "Penanda BGM ..." }),
    ).toContain("BGM");
  });
});

describe("jejak agen (domain/agentTrace)", () => {
  test("tool call diterjemahkan jadi judul + fakta bahasa polos", () => {
    const imp = describeToolCall(
      "import_source_exports",
      { children: 48, measurements: 270, immunizations: 899 },
      { taskCount: 7, referralPending: 1 },
    );
    expect(imp.title).toContain("Data dimuat");
    expect(imp.facts).toEqual([
      { label: "Balita dimuat", value: 48 },
      { label: "Penimbangan", value: 270 },
      { label: "Catatan imunisasi", value: 899 },
    ]);
    const scan = describeToolCall(
      "scan_missing_services",
      { flags: 12 },
      { taskCount: 7, referralPending: 1 },
    );
    expect(scan.facts[0]).toEqual({
      label: "Anak dengan layanan terlewat",
      value: 12,
    });
    const queue = describeToolCall(
      "build_home_visit_queue",
      { tasks: 7 },
      { taskCount: 7, referralPending: 1 },
    );
    expect(queue.facts).toEqual([
      { label: "Tugas kunjungan disiapkan", value: 7 },
      { label: "Kandidat rujukan menunggu bidan", value: 1 },
    ]);
    const approval = describeToolCall(
      "request_midwife_approval",
      { status: "PENDING_MIDWIFE_APPROVAL" },
      { taskCount: 7, referralPending: 1 },
    );
    expect(approval.description).toContain("bidan menyetujui");
  });

  test("flagBreakdown menghitung alasan dari reason_flags tugas", () => {
    const tasks = [
      { reason_flags: [{ code: "ABSENT_CURRENT" }, { code: "WEIGHT_NOT_UP" }] },
      {
        reason_flags: JSON.stringify([
          { code: "ABSENT_CURRENT" },
          { code: "IMMUNIZATION_MISSED" },
        ]),
      },
      { reason_flags: "bukan json" },
    ];
    const out = flagBreakdown(tasks);
    expect(out[0]).toEqual({
      code: "ABSENT_CURRENT",
      label: "Tidak ditimbang bulan ini",
      count: 2,
    });
    expect(out.map((f) => f.code)).toContain("WEIGHT_NOT_UP");
    expect(out.map((f) => f.code)).toContain("IMMUNIZATION_MISSED");
  });
});

describe("komunikasi WhatsApp (phone + parentReply)", () => {
  test("normalisasi nomor Indonesia ke format kanonik 62…", () => {
    expect(normalizePhone("0812-3456-7890")).toBe("6281234567890");
    expect(normalizePhone("+62 812 3456 7890")).toBe("6281234567890");
    expect(normalizePhone("81234567890")).toBe("6281234567890");
    expect(normalizePhone("KADER-01")).toBeNull();
    expect(normalizePhone(null)).toBeNull();
    expect(jidToPhone("6281234567890:12@s.whatsapp.net")).toBe("6281234567890");
    expect(phoneToJid("6281234567890")).toBe("6281234567890@s.whatsapp.net");
  });

  test("klasifikasi balasan ibu: 1/2, jadwal ulang, tanda bahaya, bebas", () => {
    expect(classifyParentReply("1")).toEqual({
      intent: "VISIT_OK",
      replyCode: "1",
    });
    expect(classifyParentReply(" 2 ")).toEqual({
      intent: "POSYANDU_OK",
      replyCode: "2",
    });
    expect(classifyParentReply("Anak saya sesak napas bun").intent).toBe(
      "DANGER_SIGN",
    );
    expect(
      classifyParentReply("Maaf, saya lagi kerja, bisa besok?").intent,
    ).toBe("RESCHEDULE");
    expect(classifyParentReply("Terima kasih informasinya")).toEqual({
      intent: "UNKNOWN",
      replyCode: "Terima kasih informasinya",
    });
  });
});

describe("paginate (query backend)", () => {
  test("memotong halaman dan meng-clamp halaman di luar rentang", () => {
    const items = Array.from({ length: 48 }, (_, i) => i + 1);
    const p2 = paginate(items, 2, 10);
    expect(p2).toMatchObject({
      page: 2,
      totalPages: 5,
      total: 48,
      from: 11,
      to: 20,
    });
    expect(p2.items[0]).toBe(11);
    expect(paginate(items, 99, 10).page).toBe(5);
    expect(paginate([], 3, 10)).toMatchObject({
      page: 1,
      totalPages: 1,
      total: 0,
      from: 0,
      to: 0,
    });
  });
});
