/**
 * Pratinjau pengingat WA manual (UNIDA-506): contoh pesan + ringkasan
 * penerima sebelum bidan menekan kirim. Angka persis datang dari
 * POST /api/pre-reminders/preview (kriteria sama dengan dispatch asli);
 * recipientPreviewText/renderPreReminderExample hanya cadangan jujur
 * bila preview server gagal dimuat, bukan angka karangan.
 */
import type { PreReminderPreview } from "./api/bidanTypes";

/** Sama dengan template bawaan server bila bidan belum mengubahnya. */
export const DEFAULT_PRE_REMINDER_TEMPLATE =
  "Assalamu'alaikum Bu {mother}, saya {kader} dari Posyandu. Mengingatkan, posyandu untuk {child} pada {date}. Jangan lupa bawa Buku KIA ya, Bu. Sampai jumpa!";

/** Label tanggal posyandu bahasa Indonesia dari tanggal ISO (YYYY-MM-DD). */
export function posyanduDateLabel(dateIso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) return dateIso;
  return new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${dateIso}T00:00:00Z`));
}

/** Contoh pesan dengan nama contoh, supaya bidan melihat isi sebelum kirim. */
export function renderPreReminderExample(
  template: string,
  dateIso: string,
): string {
  const text = template.trim() || DEFAULT_PRE_REMINDER_TEMPLATE;
  return text
    .replaceAll("{mother}", "Sari (contoh)")
    .replaceAll("{kader}", "Kader Ani (contoh)")
    .replaceAll("{child}", "Dinda (contoh)")
    .replaceAll("{date}", posyanduDateLabel(dateIso));
}

/** Cadangan bila preview server gagal: kalimat batas atas penerima. */
export function recipientPreviewText(
  childrenTotal: number | null | undefined,
): string {
  if (childrenTotal === null || childrenTotal === undefined) {
    return "Pesan dikirim ke ibu balita aktif (di bawah 5 tahun) yang nomor WA-nya tercatat. Yang tanpa nomor dilewati, yang sudah pernah menerima pengingat tanggal ini tidak dikirimi lagi.";
  }
  if (childrenTotal <= 0) {
    return "Belum ada balita terdaftar, jadi belum ada ibu yang akan menerima pengingat ini.";
  }
  return `Pesan dikirim ke hingga ${childrenTotal} ibu (semua balita terdaftar). Server menyaringnya ke balita aktif di bawah 5 tahun yang nomor WA ibunya tercatat; yang tanpa nomor dilewati dan yang sudah menerima pengingat tanggal ini tidak dikirimi lagi.`;
}

export interface CycleCloseCounts {
  pendingApproval: number;
  approved: number;
  postponed: number;
  unfinished: number;
  total: number;
}

/** Hitung tugas belum diputuskan untuk konfirmasi tutup siklus. */
export function cycleCloseCounts(
  tasks: Array<{ status?: string }> | null | undefined,
): CycleCloseCounts {
  const list = tasks ?? [];
  const pendingApproval = list.filter(
    (t) => t.status === "PENDING_MIDWIFE_APPROVAL",
  ).length;
  const approved = list.filter((t) => t.status === "APPROVED").length;
  const postponed = list.filter((t) => t.status === "DRAFT").length;
  const unfinished = list.filter(
    (t) => !["COMPLETED", "CLOSED"].includes(t.status ?? ""),
  ).length;
  return {
    pendingApproval,
    approved,
    postponed,
    unfinished,
    total: list.length,
  };
}

/** Akibat menutup siklus, disebut sebelum konfirmasi (UNIDA-506). */
export function cycleCloseConsequence(counts: CycleCloseCounts): string {
  if (counts.total === 0) {
    return "Siklus ini belum punya tugas kunjungan. Sesudah ditutup, siklus tidak bisa dibuka lagi dari halaman ini; hasil kunjungan tetap bisa diunduh sebagai CSV.";
  }
  const parts: string[] = [];
  if (counts.pendingApproval > 0)
    parts.push(`${counts.pendingApproval} menunggu persetujuan Anda`);
  if (counts.approved > 0)
    parts.push(`${counts.approved} sudah disetujui tapi belum selesai`);
  if (counts.postponed > 0) parts.push(`${counts.postponed} ditunda`);
  const undecided =
    parts.length > 0
      ? ` Masih ada ${counts.unfinished} dari ${counts.total} tugas belum selesai (${parts.join(", ")}); tugas itu tidak ikut terselesaikan hanya karena siklus ditutup.`
      : ` Semua ${counts.total} tugas sudah selesai.`;
  return `Menutup siklus mengakhiri periode ini dan tidak bisa dibatalkan dari halaman ini.${undecided} Hasil kunjungan tetap bisa diunduh sebagai CSV sesudahnya.`;
}

/** Akibat provider WA disebut terang sebelum kirim (UNIDA-506). */
export function preReminderProviderText(provider: string): string {
  return provider === "baileys"
    ? "Pesan terkirim lewat WhatsApp asli posyandu."
    : "Mode simulasi: pesan tidak terkirim ke WhatsApp ibu, hanya dicatat sistem.";
}

/** Ringkasan penerima persis dari preview server. */
export function exactRecipientPreviewText(preview: PreReminderPreview): string {
  if (preview.recipients <= 0) {
    const reasons: string[] = [];
    if (preview.skipped_no_phone > 0)
      reasons.push(
        `${preview.skipped_no_phone} ibu dilewati karena nomor WA belum tercatat`,
      );
    if (preview.already_sent > 0)
      reasons.push(
        `${preview.already_sent} sudah menerima pengingat tanggal ini`,
      );
    const suffix = reasons.length > 0 ? ` (${reasons.join("; ")}).` : ".";
    return `Tidak ada ibu yang akan menerima pengingat ini dari ${preview.eligible} balita yang memenuhi syarat${suffix}`;
  }
  const parts = [
    `Pesan akan dikirim ke ${preview.recipients} ibu, dari ${preview.eligible} balita yang memenuhi syarat`,
  ];
  if (preview.skipped_no_phone > 0)
    parts.push(
      `${preview.skipped_no_phone} dilewati karena nomor WA ibu belum tercatat`,
    );
  if (preview.already_sent > 0)
    parts.push(
      `${preview.already_sent} sudah menerima pengingat tanggal ini dan tidak dikirimi lagi`,
    );
  return `${parts.join("; ")}.`;
}
