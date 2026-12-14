import { describe, expect, test } from "bun:test";
import {
  kaderRtLoad,
  rtCoverageDrop,
  taskContextLine,
} from "../src/shared/agentContext";
import { draftFollowUpMessage } from "../src/shared/followUp";

describe("taskContextLine", () => {
  test("contoh use case: BB stagnan + imunisasi tertinggal → kalimat bidan + rekomendasi prioritas", () => {
    const line = taskContextLine(
      [
        {
          code: "WEIGHT_NOT_UP",
          detail: "Berat tidak naik/turun: 2026-10 10.2 kg → 2026-11 10.1 kg",
        },
        {
          code: "IMMUNIZATION_MISSED",
          detail: "Imunisasi terlewat menurut catatan sumber: DPT-3, MR1",
        },
      ],
      50,
    );
    expect(line).toContain("Berat badan stagnan/turun");
    expect(line).toContain("imunisasi DPT-3, MR1 tertinggal");
    expect(line).toContain("kunjungan rumah minggu ini");
  });

  test("absen beruntun menyebut jumlah bulan; BGM menandai verifikasi bidan", () => {
    const line = taskContextLine(
      [
        {
          code: "ABSENT_CURRENT",
          detail: "Tidak tercatat ditimbang pada 2026-11",
        },
        {
          code: "ABSENT_STREAK",
          detail: "Absen 3 bulan beruntun (terakhir 2026-08)",
        },
        { code: "SOURCE_MARKER_BGM", detail: "Penanda BGM dari sumber" },
      ],
      30,
    );
    expect(line.toLowerCase()).toContain("absen timbang 3 bulan beruntun");
    expect(line).not.toContain("belum tercatat ditimbang bulan ini"); // redundan dengan streak
    expect(line).toContain("perlu diverifikasi bidan");
  });
});

describe("kaderRtLoad", () => {
  test("RT kelebihan beban → saran pindah ke kader teringan", () => {
    const tasks = [
      ...Array.from({ length: 6 }, () => ({
        rt_rw: "RT 02/RW 05",
        assigned_kader_id: "K1",
        status: "PENDING_MIDWIFE_APPROVAL",
      })),
      {
        rt_rw: "RT 01/RW 05",
        assigned_kader_id: "K2",
        status: "PENDING_MIDWIFE_APPROVAL",
      },
      { rt_rw: "RT 03/RW 05", assigned_kader_id: "K2", status: "COMPLETED" }, // tidak dihitung
    ];
    const rows = kaderRtLoad(
      tasks,
      [
        { kader_user_id: "K1", rt_rw: "RT 02/RW 05" },
        { kader_user_id: "K2", rt_rw: "RT 01/RW 05" },
      ],
      (id) => (id === "K1" ? "Kader Sari" : "Kader Budi"),
    );

    expect(rows[0]).toMatchObject({
      rt_rw: "RT 02/RW 05",
      pending: 6,
      kader_label: "Kader Sari",
    });
    expect(rows[0].suggestion).toContain("Kader Budi");
    expect(rows.find((r) => r.rt_rw === "RT 01/RW 05")?.suggestion).toBeNull();
  });
});

describe("rtCoverageDrop", () => {
  test("RT dengan penurunan timbang terbesar terdeteksi", () => {
    const children = [
      { id: "A", rt_rw: "RT 01/RW 05", status: "ACTIVE" },
      { id: "B", rt_rw: "RT 01/RW 05", status: "ACTIVE" },
      { id: "C", rt_rw: "RT 02/RW 05", status: "ACTIVE" },
      { id: "D", rt_rw: "RT 02/RW 05", status: "ACTIVE" },
    ];
    const m = (child_id: string, period_label: string) => ({
      child_id,
      period_label,
    });
    const drop = rtCoverageDrop(
      children,
      [
        m("A", "2026-10"),
        m("B", "2026-10"),
        m("C", "2026-10"),
        m("D", "2026-10"),
        m("A", "2026-11"), // RT01 50%, RT02 0%
      ],
      "2026-11",
    );
    expect(drop).toMatchObject({
      rt_rw: "RT 02/RW 05",
      rate_prev: 100,
      rate_now: 0,
      drop_points: 100,
    });
  });
});

describe("draftFollowUpMessage", () => {
  test("imunisasi: menyebut antigen tertinggal & nama ibu/anak", () => {
    const msg = draftFollowUpMessage({
      outcomeCode: "VISITED_IMMUNIZATION_SCHEDULE",
      motherName: "Sari Wulandari",
      childName: "Aisyah Putri",
      posyanduName: "Melati",
      reasonFlags: [
        {
          code: "IMMUNIZATION_MISSED",
          detail: "Imunisasi terlewat menurut catatan sumber: DPT-3",
        },
      ],
    });
    expect(msg).toContain("Ibu Sari");
    expect(msg).toContain("Aisyah");
    expect(msg).toContain("DPT-3");
    expect(msg).toContain("Posyandu Melati");
  });

  test("nama posyandu yang sudah berawalan 'Posyandu' tidak digandakan", () => {
    const msg = draftFollowUpMessage({
      outcomeCode: "VISITED_BRING_CHILD",
      motherName: "Dewi",
      childName: "Bima",
      posyanduName: "Posyandu Melati",
    });
    expect(msg).toContain("dari Posyandu Melati.");
    expect(msg).not.toContain("Posyandu Posyandu");
  });

  test("tanda bahaya: eskalasi ke bidan tanpa nasihat klinis", () => {
    const msg = draftFollowUpMessage({
      outcomeCode: "DANGER_SIGN",
      motherName: "Dewi",
      childName: "Bima",
      posyanduName: "Melati",
    });
    expect(msg).toContain("bidan akan segera menghubungi");
    expect(msg).toContain("fasilitas kesehatan");
  });

  test("semua outcome menghasilkan draf non-kosong", () => {
    for (const outcomeCode of [
      "VISITED_BRING_CHILD",
      "HOUSE_EMPTY",
      "MOVED",
      "REFUSED",
      "CHILD_SICK",
      "RESCHEDULE_PARENT_CHOICE",
    ] as const) {
      const msg = draftFollowUpMessage({
        outcomeCode,
        motherName: "Ani",
        childName: "Raka",
        posyanduName: "Melati",
      });
      expect(msg.length).toBeGreaterThan(80);
      expect(msg).toContain("Raka");
    }
  });
});
