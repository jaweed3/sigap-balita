import pino from "pino";

/**
 * Logger proses satu-satunya untuk kode server aplikasi.
 *
 * Invariant: logika domain/service tidak menulis ke console langsung —
 * output terstruktur pino bisa disaring per level di produksi
 * (LOG_LEVEL=silent menghilangkan log info saat tak diperlukan).
 * Adapter infra (Baileys) tetap boleh memakai console bawaan socket-nya;
 * override Biome untuk folder adapters mengizinkan itu secara eksplisit.
 */
export const logger = pino({
  level: process.env.LOG_LEVEL ?? "info",
});
