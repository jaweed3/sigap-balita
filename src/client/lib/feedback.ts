export type FeedbackKind = "success" | "error";

/**
 * Durasi auto-tutup popup feedback (UNIDA-503). Error TIDAK auto-tutup:
 * pesan gagal harus sempat dibaca dan ditutup sendiri oleh pengguna.
 * Override eksplisit (termasuk null) selalu menang.
 */
export function feedbackAutoCloseMs(
  kind: FeedbackKind,
  override?: Partial<Record<FeedbackKind, number | null>>,
): number | null {
  if (override && kind in override) return override[kind] ?? null;
  return kind === "success" ? 2600 : null;
}
