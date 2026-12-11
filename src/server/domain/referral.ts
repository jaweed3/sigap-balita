/**
 * Aturan alur rujukan (domain backend — murni, tanpa DB/UI).
 *
 * Tujuan akhir selalu Puskesmas binaan posyandu. Empat langkah:
 *  1. Kandidat terdeteksi  (pindaian BGM / tanda bahaya kader / dibuat bidan)
 *     → PENDING_MIDWIFE_APPROVAL
 *  2. Keputusan bidan      APPROVE → APPROVED (siap dikirim) | REJECT → REJECTED (terminal)
 *  3. Dikirim ke Puskesmas APPROVED → SENT
 *  4. Selesai ditangani    SENT → RESOLVED
 * Transisi di luar urutan ditolak — tidak ada rujukan yang "melayang" tanpa jejak.
 */

export type ReferralStatus =
  "PENDING_MIDWIFE_APPROVAL" | "APPROVED" | "SENT" | "RESOLVED" | "REJECTED";

export type ReferralAction = "APPROVE" | "REJECT" | "SEND" | "RESOLVE";

/** Aksi berikutnya yang sah dari status ini — dipakai UI untuk satu tombol konteks. */
export type NextReferralAction = "decide" | "send" | "resolve" | null;

export function referralStepIndex(status: string): number {
  switch (status) {
    case "PENDING_MIDWIFE_APPROVAL":
      return 0;
    case "APPROVED":
      return 1;
    case "SENT":
      return 2;
    case "RESOLVED":
      return 3;
    default:
      return -1; // REJECTED / tidak dikenal
  }
}

export function nextReferralAction(status: string): NextReferralAction {
  switch (status) {
    case "PENDING_MIDWIFE_APPROVAL":
      return "decide";
    case "APPROVED":
      return "send";
    case "SENT":
      return "resolve";
    default:
      return null;
  }
}

export type ReferralTransition =
  { ok: true; to: ReferralStatus } | { ok: false; message: string };

export function transitionReferral(
  status: string,
  action: ReferralAction,
): ReferralTransition {
  if (action === "APPROVE" || action === "REJECT") {
    if (status !== "PENDING_MIDWIFE_APPROVAL") {
      return {
        ok: false,
        message: `Rujukan sudah berstatus ${status} — keputusan bidan hanya untuk kandidat baru`,
      };
    }
    return { ok: true, to: action === "APPROVE" ? "APPROVED" : "REJECTED" };
  }
  if (action === "SEND") {
    if (status !== "APPROVED") {
      return {
        ok: false,
        message:
          "Rujukan harus disetujui bidan terlebih dulu sebelum dikirim ke Puskesmas",
      };
    }
    return { ok: true, to: "SENT" };
  }
  // RESOLVE
  if (status !== "SENT") {
    return {
      ok: false,
      message:
        "Rujukan baru bisa ditandai selesai setelah dikirim ke Puskesmas",
    };
  }
  return { ok: true, to: "RESOLVED" };
}

/** Sumber kandidat rujukan, untuk label tampilan di UI. */
export function referralSourceLabel(r: {
  source_task_id?: string | null;
  reason?: string | null;
}): string {
  if (r.source_task_id) return "Laporan tanda bahaya kader saat kunjungan";
  if ((r.reason ?? "").toUpperCase().includes("BGM"))
    return "Pindaian penanda BGM dari sumber data";
  return "Dibuat manual oleh bidan";
}
