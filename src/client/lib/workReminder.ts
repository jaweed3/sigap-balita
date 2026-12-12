/**
 * Pengingat istirahat sederhana: setelah aplikasi dibuka 8 jam dalam satu
 * hari kalender (per perangkat), ingatkan tenaga kesehatan untuk jeda.
 * Ini pengingat lembut non-modal — bukan alarm, bukan pelacak kehadiran:
 * tab yang tertinggal terbuka tidak dianggap pelanggaran apa pun.
 */

export const WORK_LIMIT_MS = 8 * 60 * 60 * 1000;
export const WORK_SNOOZE_MS = 30 * 60 * 1000;

export function localDayKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function workStartStorageKey(now: Date): string {
  return `sigap-kerja-mulai:${localDayKey(now)}`;
}

export function workSnoozeStorageKey(now: Date): string {
  return `sigap-kerja-ingatkan-lagi:${localDayKey(now)}`;
}

/** Jatuh tempo bila sudah melewati batas hari ini dan tidak sedang ditunda. */
export function isWorkReminderDue(
  startMs: number | null | undefined,
  snoozeUntilMs: number | null | undefined,
  nowMs: number,
): boolean {
  if (!startMs || Number.isNaN(startMs)) return false;
  if (snoozeUntilMs && nowMs < snoozeUntilMs) return false;
  return nowMs - startMs >= WORK_LIMIT_MS;
}

/** Label jam mulai kerja untuk teks pengingat, mis. "07.30". */
export function workStartLabel(startMs: number): string {
  return new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(startMs));
}
