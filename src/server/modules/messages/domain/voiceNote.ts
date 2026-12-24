/**
 * Batas voice note WA masuk (UNIDA-514): metadata dicek sebelum audio
 * diunduh ke memori dan sebelum STT berbayar dipanggil. Voice note
 * pendataan wajar <2 menit; di atas itu ditolak tanpa unduh/transkrip.
 */
export const VOICE_NOTE_MAX_SECONDS = 120;
export const VOICE_NOTE_MAX_BYTES = 2 * 1024 * 1024;

export function isVoiceNoteWithinLimits(meta: {
  seconds?: number | null;
  fileLength?: number | null;
  byteLength?: number | null;
}): boolean {
  if (
    typeof meta.seconds === "number" &&
    meta.seconds > VOICE_NOTE_MAX_SECONDS
  ) {
    return false;
  }
  if (
    typeof meta.fileLength === "number" &&
    meta.fileLength > VOICE_NOTE_MAX_BYTES
  ) {
    return false;
  }
  if (
    typeof meta.byteLength === "number" &&
    meta.byteLength > VOICE_NOTE_MAX_BYTES
  ) {
    return false;
  }
  return true;
}

/** fileLength Baileys bisa number, string, atau Long {low, high}. */
export function parseBaileysFileLength(raw: unknown): number | null {
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  if (typeof raw === "string" && raw.trim() !== "") {
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  }
  if (raw && typeof raw === "object") {
    const rec = raw as { low?: unknown; high?: unknown };
    if (typeof rec.low === "number" && typeof rec.high === "number") {
      return rec.high * 2 ** 32 + (rec.low >>> 0);
    }
  }
  return null;
}
