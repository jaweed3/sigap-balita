/**
 * Efek suara aksi ala game, disintesis WebAudio (tanpa file audio).
 * AudioContext dibuat malas pada interaksi pengguna pertama (klik tombol),
 * jadi tidak ada bunyi yang diputar sebelum ada gestur. Default MATI
 * (UNIDA-519): hanya bunyi bila pengguna menyalakannya di Pengaturan.
 */

const STORAGE_KEY = "sigap_sfx_enabled";

/** Hanya "1" (pernah dinyalakan eksplisit) yang berarti nyala. */
export function sfxEnabledFromValue(value: string | null): boolean {
  return value === "1";
}

export function sfxEnabled(): boolean {
  try {
    return sfxEnabledFromValue(localStorage.getItem(STORAGE_KEY));
  } catch {
    return false;
  }
}

export function setSfxEnabled(on: boolean): void {
  try {
    localStorage.setItem(STORAGE_KEY, on ? "1" : "0");
  } catch {
    // penyimpanan tidak tersedia — suara hanya sub-sesi ini
  }
}

let ctx: AudioContext | null = null;

function audioCtx(): AudioContext | null {
  if (!sfxEnabled() || typeof window === "undefined") return null;
  try {
    const AC =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AC) return null;
    ctx ??= new AC();
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(
  freqStart: number,
  freqEnd: number,
  offsetSec: number,
  durationSec: number,
  type: OscillatorType = "triangle",
  peak = 0.12,
): void {
  const c = audioCtx();
  if (!c) return;
  const t = c.currentTime + offsetSec;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, t);
  osc.frequency.exponentialRampToValueAtTime(
    Math.max(freqEnd, 1),
    t + durationSec,
  );
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(peak, t + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + durationSec);
  osc.connect(gain).connect(c.destination);
  osc.start(t);
  osc.stop(t + durationSec + 0.05);
}

/**
 * Hasil aksi berhasil: chime naik dua nada + kilau — rasa "misi selesai" ala game.
 * Diputar FeedbackPopup saat hasil aksi diketahui, bukan saat klik tombol,
 * supaya semua situasi (bidan, kader, vaksin, pengaturan) berbunyi konsisten.
 */
export function playSuccess(): void {
  tone(659, 659, 0, 0.12);
  tone(880, 880, 0.09, 0.2);
  tone(1318, 1318, 0.18, 0.24, "sine", 0.05);
}

/** Hasil aksi gagal: dua nada turun lembut — jelas gagal, tidak mengagetkan. */
export function playError(): void {
  tone(233, 233, 0, 0.14, "triangle", 0.09);
  tone(185, 185, 0.12, 0.22, "triangle", 0.09);
}

/** Navigasi slide onboarding: klik naik sangat pendek & pelan. */
export function playSlide(): void {
  tone(540, 680, 0, 0.07, "sine", 0.045);
}

/** Masuk Mode Agen: sapuan naik mengikuti circular reveal dari tombol FAB. */
export function playWhoosh(): void {
  tone(240, 920, 0, 0.42, "sine", 0.1);
  tone(480, 1440, 0.06, 0.34, "triangle", 0.045);
}

/**
 * Langkah graph Mode Agen (1 mencari · 2 tool · 3 menyusun): blip naik
 * pendek per tahap supaya progres terdengar tanpa file audio. Tahap 4
 * (hasil) memakai playSuccess/playError yang sudah ada.
 */
export function playStep(phase: 1 | 2 | 3): void {
  if (phase === 1) tone(520, 560, 0, 0.07, "sine", 0.045);
  else if (phase === 2) {
    tone(660, 660, 0, 0.06, "triangle", 0.06);
    tone(880, 880, 0.055, 0.09, "triangle", 0.055);
  } else {
    tone(740, 990, 0, 0.11, "sine", 0.06);
  }
}

/** Keluar Mode Agen: sapuan turun, kebalikan masuk. */
export function playWhooshDown(): void {
  tone(920, 240, 0, 0.32, "sine", 0.09);
  tone(1440, 480, 0.04, 0.26, "triangle", 0.04);
}
