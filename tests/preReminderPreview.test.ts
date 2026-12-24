import { describe, expect, test } from "bun:test";
import {
  cycleCloseConsequence,
  cycleCloseCounts,
  exactRecipientPreviewText,
  preReminderProviderText,
  recipientPreviewText,
  renderPreReminderExample,
} from "../src/client/lib/preReminder";

describe("pratinjau pengingat WA (UNIDA-506)", () => {
  test("contoh pesan mengisi semua placeholder template", () => {
    const text = renderPreReminderExample(
      "Bu {mother}, posyandu {child} pada {date} bersama {kader}.",
      "2026-12-25",
    );
    expect(text).not.toContain("{");
    expect(text).toContain("25 Desember 2026");
  });

  test("template kosong memakai bawaan, bukan pesan kosong", () => {
    expect(renderPreReminderExample("  ", "2026-12-25")).toContain("Buku KIA");
  });

  test("penerima disebut sebagai batas atas + saringan server", () => {
    expect(recipientPreviewText(48)).toContain("hingga 48 ibu");
    expect(recipientPreviewText(48)).toContain("nomor WA");
    expect(recipientPreviewText(0)).toContain("Belum ada balita");
    expect(recipientPreviewText(null)).not.toContain("hingga");
  });
});

describe("pratinjau exact dari server (UNIDA-506 wiring)", () => {
  const base = {
    ok: true,
    posyandu_date: "2026-12-25",
    offset_days: 1,
    eligible: 10,
    recipients: 7,
    skipped_no_phone: 2,
    already_sent: 1,
    example_message: "Bu Sari, ...",
    provider: "simulated",
  };
  test("angka persis + alasan lewati + sudah terkirim", () => {
    const text = exactRecipientPreviewText(base);
    expect(text).toContain("dikirim ke 7 ibu, dari 10 balita");
    expect(text).toContain("2 dilewati karena nomor WA");
    expect(text).toContain("1 sudah menerima pengingat tanggal ini");
  });
  test("nol penerima disebut apa adanya", () => {
    const text = exactRecipientPreviewText({
      ...base,
      recipients: 0,
      skipped_no_phone: 3,
      already_sent: 7,
    });
    expect(text).toContain("Tidak ada ibu yang akan menerima");
    expect(text).toContain("3 ibu dilewati");
  });
  test("provider simulasi vs WA asli dibedakan", () => {
    expect(preReminderProviderText("simulated")).toContain("tidak terkirim");
    expect(preReminderProviderText("baileys")).toContain("WhatsApp asli");
  });
});

describe("konfirmasi tutup siklus (UNIDA-506)", () => {
  test("menghitung tugas belum diputuskan per status", () => {
    const counts = cycleCloseCounts([
      { status: "PENDING_MIDWIFE_APPROVAL" },
      { status: "PENDING_MIDWIFE_APPROVAL" },
      { status: "APPROVED" },
      { status: "DRAFT" },
      { status: "COMPLETED" },
    ]);
    expect(counts).toEqual({
      pendingApproval: 2,
      approved: 1,
      postponed: 1,
      unfinished: 4,
      total: 5,
    });
    const text = cycleCloseConsequence(counts);
    expect(text).toContain("2 menunggu persetujuan");
    expect(text).toContain("tidak bisa dibatalkan");
  });

  test("semua selesai / kosong tetap menyebut akibatnya", () => {
    expect(
      cycleCloseConsequence(cycleCloseCounts([{ status: "COMPLETED" }])),
    ).toContain("Semua 1 tugas sudah selesai");
    expect(cycleCloseConsequence(cycleCloseCounts([]))).toContain(
      "belum punya tugas",
    );
  });
});
