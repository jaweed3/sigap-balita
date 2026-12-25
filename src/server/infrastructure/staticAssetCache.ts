import { readFileSync, statSync } from "node:fs";
import { brotliCompressSync, gzipSync } from "node:zlib";
import {
  acceptsEncoding,
  isCompressibleContentType,
  MIN_COMPRESS_BYTES,
} from "./compression";

/**
 * Cache aset statis in-memory (UNIDA-520): file build (JS/CSS/HTML/gambar
 * publik) tidak dibaca + dikompresi brotli/gzip sync ulang tiap request.
 *
 * - Kunci path + encoding (identity/br/gzip); entri divalidasi mtime+size
 *   file saat ini, jadi rebuild yang mengganti file langsung terlihat
 *   tanpa restart (nama aset ber-hash berubah, index.html tidak).
 * - Varian terkompresi hanya untuk content-type teks >= 2 KB, aturan sama
 *   dengan compression.ts; respons yang sudah ber-Content-Encoding
 *   dilewati mapResponse, security header tetap ditempel pipeline.
 * - Batas total wajar (default 32 MiB, per file 8 MiB): file besar
 *   (audio) tidak masuk cache dan dibaca apa adanya seperti sebelumnya.
 *   Eviksi entri tertua (urutan Map, hit menyegarkan posisi).
 */
export type StaticEncoding = "br" | "gzip" | null;

export interface StaticAsset {
  body: Buffer;
  encoding: StaticEncoding;
}

interface CacheEntry {
  mtimeMs: number;
  size: number;
  body: Buffer;
}

export interface StaticAssetCacheOptions {
  maxTotalBytes?: number;
  maxFileBytes?: number;
}

const DEFAULT_MAX_TOTAL_BYTES = 32 * 1024 * 1024;
const DEFAULT_MAX_FILE_BYTES = 8 * 1024 * 1024;

export function createStaticAssetCache(options: StaticAssetCacheOptions = {}) {
  const maxTotalBytes = options.maxTotalBytes ?? DEFAULT_MAX_TOTAL_BYTES;
  const maxFileBytes = options.maxFileBytes ?? DEFAULT_MAX_FILE_BYTES;
  const entries = new Map<string, CacheEntry>();
  let totalBytes = 0;

  function evictUntilFits(incoming: number): void {
    for (const [key, entry] of entries) {
      if (totalBytes + incoming <= maxTotalBytes) break;
      entries.delete(key);
      totalBytes -= entry.body.length;
    }
  }

  function lookup(key: string, mtimeMs: number, size: number): Buffer | null {
    const hit = entries.get(key);
    if (!hit) return null;
    if (hit.mtimeMs !== mtimeMs || hit.size !== size) {
      entries.delete(key);
      totalBytes -= hit.body.length;
      return null;
    }
    // Segarkan posisi LRU.
    entries.delete(key);
    entries.set(key, hit);
    return hit.body;
  }

  function store(
    key: string,
    mtimeMs: number,
    size: number,
    body: Buffer,
  ): void {
    if (body.length > maxTotalBytes) return;
    const previous = entries.get(key);
    if (previous) {
      entries.delete(key);
      totalBytes -= previous.body.length;
    }
    evictUntilFits(body.length);
    entries.set(key, { mtimeMs, size, body });
    totalBytes += body.length;
  }

  /**
   * Sajikan file statis; null bila bukan file (pemanggil yang memutuskan
   * 404 vs fallback SPA). acceptEncoding mentah dari header request.
   */
  function serve(
    filePath: string,
    contentType: string,
    acceptEncoding: string,
  ): StaticAsset | null {
    let stat: ReturnType<typeof statSync>;
    try {
      stat = statSync(filePath);
    } catch {
      return null;
    }
    if (!stat.isFile()) return null;

    const cacheable = stat.size <= maxFileBytes;
    const wantsBr = acceptsEncoding(acceptEncoding, "br");
    const wantsGzip = acceptsEncoding(acceptEncoding, "gzip");
    const compressible =
      stat.size >= MIN_COMPRESS_BYTES && isCompressibleContentType(contentType);
    const encoding: StaticEncoding = !compressible
      ? null
      : wantsBr
        ? "br"
        : wantsGzip
          ? "gzip"
          : null;

    if (!cacheable) {
      // File besar: perilaku lama persis (baca segar, kompresi bila
      // berlaku diserahkan mapResponse).
      return { body: readFileSync(filePath), encoding: null };
    }

    const key = `${filePath}\0${encoding ?? "identity"}`;
    const cached = lookup(key, stat.mtimeMs, stat.size);
    if (cached) return { body: cached, encoding };

    const rawKey = `${filePath}\0identity`;
    let raw =
      encoding === null ? null : lookup(rawKey, stat.mtimeMs, stat.size);
    if (!raw) {
      raw = readFileSync(filePath);
      store(rawKey, stat.mtimeMs, stat.size, raw);
    }
    if (encoding === null) return { body: raw, encoding };

    const body = encoding === "br" ? brotliCompressSync(raw) : gzipSync(raw);
    store(key, stat.mtimeMs, stat.size, body);
    return { body, encoding };
  }

  return {
    serve,
    stats: () => ({ entries: entries.size, totalBytes }),
    clear: () => {
      entries.clear();
      totalBytes = 0;
    },
  };
}

/** Instance proses untuk route statis di app.ts. */
export const staticAssetCache = createStaticAssetCache();
