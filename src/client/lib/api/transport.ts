import { treaty } from "@elysiajs/eden";
import type { App } from "../../../server/index";

/**
 * Cache ETag in-memory untuk GET: endpoint read menjawab 304 bila
 * If-None-Match cocok (lihat httpCache.ts di server), dan fetcher ini
 * menyintesis respons 200 dari body tersimpan supaya Treaty tidak
 * melihat `data: null`. Cache per tab/sesi saja — bukan pengganti
 * cache HTTP browser, dan tidak pernah dipakai untuk non-GET.
 */
const etagBodyCache = new Map<
  string,
  { etag: string; bodyText: string; contentType: string }
>();

async function cachingFetcher(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const method = (
    init?.method ?? (input instanceof Request ? input.method : "GET")
  ).toUpperCase();
  if (method !== "GET") return fetch(input, init);
  const url =
    input instanceof Request
      ? input.url
      : input instanceof URL
        ? input.href
        : String(input);
  const headers = new Headers(
    init?.headers ?? (input instanceof Request ? input.headers : undefined),
  );
  const cached = etagBodyCache.get(url);
  if (cached) headers.set("if-none-match", cached.etag);
  const res = await fetch(input, { ...init, headers });
  if (res.status === 304 && cached) {
    return new Response(cached.bodyText, {
      status: 200,
      headers: { "content-type": cached.contentType },
    });
  }
  const etag = res.headers.get("etag");
  if (res.ok && etag) {
    const bodyText = await res.clone().text();
    etagBodyCache.set(url, {
      etag,
      bodyText,
      contentType: res.headers.get("content-type") ?? "application/json",
    });
  }
  return res;
}

export const api = treaty<App>(
  typeof window !== "undefined"
    ? window.location.origin
    : "http://localhost:3000",
  // parseDate dimatikan: Eden me-revive string tanggal ("2026-01-04",
  // "17/08/2025") menjadi objek Date, yang Solid render sebagai teks kosong
  // (kolom tanggal Validasi Impor) dan gagal mengisi <input type="date">.
  // Semua tanggal di aplikasi ini diperlakukan sebagai string ISO.
  { parseDate: false, fetcher: cachingFetcher as typeof fetch },
);

/**
 * Gagal jaringan yang teridentifikasi jelas (treaty/fetch tidak pernah
 * mencapai server). Mewarisi TypeError agar deteksi lama tetap bekerja,
 * dan membawa `code` stabil supaya `isNetworkError` mengenali tipe ini —
 * bukan tebakan regex atas pesan generik. Mutasi kader yang gagal dengan
 * error ini boleh masuk antrean offline; penolakan server (400/403/409)
 * tidak pernah menjadi NetworkError.
 */
export class NetworkError extends TypeError {
  readonly code = "NETWORK_ERROR";
  constructor(
    message = "Tidak dapat terhubung ke server. Periksa koneksi lalu coba lagi.",
  ) {
    super(message);
    this.name = "NetworkError";
  }
}

/** Error treaty saat request tidak pernah sampai ke server (fetch gagal total). */
function isTreatyNetworkError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const rec = error as { status?: unknown; value?: unknown };
  const value: unknown = rec.value;
  if (value instanceof TypeError) return true;
  if (rec.status === 0) return true;
  const code =
    value && typeof value === "object"
      ? (value as { code?: unknown }).code
      : undefined;
  if (
    typeof code === "string" &&
    /ECONN|ENOTFOUND|EAI_AGAIN|ETIMEDOUT|UND_ERR|ERR_NETWORK|FailedToFetch|NetworkError/i.test(
      code,
    )
  ) {
    return true;
  }
  return false;
}

function isThrownNetworkError(e: unknown): boolean {
  if (e instanceof TypeError) return true;
  const msg = e instanceof Error ? e.message : String(e ?? "");
  return /fetch|network|load failed|offline/i.test(msg);
}

/**
 * Legacy unwrap tanpa tipe — dipertahankan hanya untuk call-site lama
 * yang respons server-nya masih `unknown`. Kode baru wajib memakai
 * helper bertipe di bawah ini, bukan `unwrap(... as any)`.
 */
export async function unwrap(
  result: Promise<{ data: any; error: any }>,
): Promise<any> {
  let data: any;
  let error: any;
  try {
    ({ data, error } = await result);
  } catch (e) {
    if (isThrownNetworkError(e)) throw new NetworkError();
    throw e;
  }
  if (error) {
    if (isTreatyNetworkError(error)) throw new NetworkError();
    const value: unknown = error.value;
    const baseMessage =
      value &&
      typeof value === "object" &&
      "error" in value &&
      typeof value.error === "string"
        ? value.error
        : "Permintaan gagal. Coba lagi.";
    const fieldMessages =
      value &&
      typeof value === "object" &&
      "fields" in value &&
      Array.isArray(value.fields)
        ? value.fields
            .map((f) =>
              f && typeof f === "object" && "message" in f
                ? String(f.message)
                : "",
            )
            .filter(Boolean)
        : [];
    const message = fieldMessages.length
      ? `${baseMessage}: ${fieldMessages.join("; ")}`
      : baseMessage;
    throw new Error(message);
  }
  if (data === null || data === undefined)
    throw new Error("Respons kosong dari server.");
  return data;
}

// ── Helper API bertipe (satu-satunya tempat cast batas treaty→DTO) ──
// Handler server mengembalikan `Response | DTO` (error auth), sehingga tipe
// treaty ikut tercemar Response. Cast terpusat di sini mengubahnya menjadi
// DTO murni; runtime tidak berubah (respons error sudah dibuang unwrap).

export async function typed<T>(
  result: Promise<{ data: unknown; error: any }>,
): Promise<T> {
  const data = await unwrap(result);
  return data as T;
}
