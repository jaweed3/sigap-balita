import { brotliCompressSync, gzipSync } from "node:zlib";

/**
 * Kompresi respons (brotli > gzip) sebagai handler `mapResponse` Elysia.
 *
 * Dipasang inline di createApp (bukan plugin terenkapsulasi) supaya hook
 * berlaku untuk semua route termasuk sub-plugin auth/bidan/kader.
 * Plugin komunitas tidak dipakai: versi Elysia di repo berubah-ubah
 * (package.json ^1.2.0, terpasang 1.4.x) dan perilaku plugin eksternal
 * terhadap stream SSE sulit diaudit — implementasi ini ±60 baris dan
 * perilakunya eksplisit di bawah.
 *
 * Aturan:
 * - Hanya body >= 2 KB yang dikompresi; di bawah itu overhead > manfaat.
 * - Hanya content-type teks (JSON/teks/JS/CSS/SVG/XML). SSE, multipart,
 *   CSV unduhan, gambar, dan octet-stream dilewati — mengompresi SSE
 *   akan menahan event sampai buffer penuh dan merusak real-time-nya.
 * - Respons yang sudah punya Content-Encoding tidak disentuh.
 */
/** Ambang kompresi bersama respons dinamis & aset statis (UNIDA-520). */
export const MIN_COMPRESS_BYTES = 2048;

export function isCompressibleContentType(contentType: string): boolean {
  const ct = contentType.split(";")[0].trim().toLowerCase();
  if (ct.includes("text/event-stream") || ct.includes("multipart/"))
    return false;
  if (ct === "text/csv") return false;
  return (
    ct === "application/json" ||
    ct === "application/javascript" ||
    ct === "image/svg+xml" ||
    ct.startsWith("text/") ||
    ct.endsWith("+json") ||
    ct.endsWith("+xml")
  );
}

export function acceptsEncoding(
  acceptEncoding: string,
  token: string,
): boolean {
  // Token bisa diikuti bobot kualitas: "br, gzip;q=0.8".
  return acceptEncoding
    .split(",")
    .some((part) => part.trim().split(";")[0].trim().toLowerCase() === token);
}

export async function compressMapResponse({
  response,
  request,
  set,
}: {
  response: unknown;
  request: Request;
  set: { status?: unknown; headers?: Record<string, unknown> };
}): Promise<Response | void> {
  const acceptEncoding = request.headers.get("accept-encoding") ?? "";
  const wantsBr = acceptsEncoding(acceptEncoding, "br");
  const wantsGzip = acceptsEncoding(acceptEncoding, "gzip");
  if (!wantsBr && !wantsGzip) return undefined;

  // Normalisasi respons mentah (objek/string) maupun Response utuh menjadi
  // buffer + header, supaya satu jalur kompresi untuk semuanya.
  let body: Buffer;
  let status: number;
  const headers = new Headers();
  const extraHeaders = (set.headers ?? {}) as Record<
    string,
    string | string[] | undefined
  >;
  for (const [key, value] of Object.entries(extraHeaders)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) for (const v of value) headers.append(key, v);
    else headers.set(key, value);
  }
  if (response instanceof Response) {
    status = response.status;
    response.headers.forEach((value, key) => {
      headers.set(key, value);
    });
    // PENTING: periksa content-type SEBELUM membaca body. Stream SSE tidak
    // pernah selesai — membaca arrayBuffer()-nya akan menggantung respons
    // selamanya. Tipe yang dilewati tidak disentuh sama sekali.
    const earlyType = headers.get("content-type") ?? "";
    if (
      headers.has("content-encoding") ||
      !isCompressibleContentType(earlyType)
    ) {
      return undefined;
    }
    body = Buffer.from(await response.clone().arrayBuffer());
  } else if (typeof response === "string") {
    status = typeof set.status === "number" ? set.status : 200;
    if (!headers.has("content-type"))
      headers.set("content-type", "text/plain;charset=utf-8");
    body = Buffer.from(response);
  } else if (response === null || response === undefined) {
    return undefined;
  } else {
    status = typeof set.status === "number" ? set.status : 200;
    if (!headers.has("content-type"))
      headers.set("content-type", "application/json;charset=utf-8");
    body = Buffer.from(JSON.stringify(response));
  }

  const contentType = headers.get("content-type") ?? "";
  if (
    body.length < MIN_COMPRESS_BYTES ||
    headers.has("content-encoding") ||
    !isCompressibleContentType(contentType)
  ) {
    // Tidak dikompresi: kembalikan respons asli agar Elysia tetap yang
    // menangani serialisasi & header default-nya.
    return undefined;
  }

  const encoding = wantsBr ? "br" : "gzip";
  const compressed = wantsBr ? brotliCompressSync(body) : gzipSync(body);
  headers.set("content-encoding", encoding);
  headers.set("vary", "Accept-Encoding");
  headers.delete("content-length");
  return new Response(compressed, { status, headers });
}
