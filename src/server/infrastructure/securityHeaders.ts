/**
 * Security header untuk semua respons + guard CSRF berbasis Origin.
 *
 * CSP dikirim sebagai Report-Only dulu (keputusan 15 Des 2026): browser
 * mencatat pelanggaran tanpa memblokir, sampai satu siklus terverifikasi
 * bersih lalu dinaikkan ke header enforce biasa. Nilai CSP disesuaikan isi
 * aplikasi saat ini: Google Fonts (style/font), inline <style>/atribut
 * style Solid ('unsafe-inline' khusus style), QR pairing Baileys (img
 * data:), audio (media blob:), service worker (worker-src 'self').
 */

const isProduction = () => process.env.NODE_ENV === "production";

const CSP_VALUE = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data:",
  "media-src 'self' blob:",
  "connect-src 'self'",
  "worker-src 'self'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "base-uri 'none'",
  "object-src 'none'",
].join("; ");

function applySecurityHeaders(headers: Headers): void {
  if (!headers.has("content-security-policy-report-only")) {
    headers.set(
      "content-security-policy-report-only",
      isProduction() ? `${CSP_VALUE}; upgrade-insecure-requests` : CSP_VALUE,
    );
  }
  if (!headers.has("x-content-type-options")) {
    headers.set("x-content-type-options", "nosniff");
  }
  if (!headers.has("x-frame-options")) {
    headers.set("x-frame-options", "DENY");
  }
  if (!headers.has("referrer-policy")) {
    headers.set("referrer-policy", "strict-origin-when-cross-origin");
  }
  if (!headers.has("permissions-policy")) {
    headers.set(
      "permissions-policy",
      "camera=(), microphone=(), geolocation=()",
    );
  }
  if (isProduction() && !headers.has("strict-transport-security")) {
    headers.set(
      "strict-transport-security",
      "max-age=31536000; includeSubDomains",
    );
  }
}

/**
 * mapResponse Elysia: tempel header ke respons Response utuh (termasuk
 * statis/SSE/kompresi); untuk respons objek/string, tulis ke set.headers
 * agar serialisasi Elysia ikut membawanya.
 */
export function securityHeadersMapResponse({
  response,
  set,
}: {
  response: unknown;
  set: { headers?: Record<string, unknown> };
}): Response | void {
  if (response instanceof Response) {
    try {
      applySecurityHeaders(response.headers);
      return undefined;
    } catch {
      // Header respons tidak bisa dimutasi di runtime ini — bangun ulang.
    }
    const headers = new Headers(response.headers);
    applySecurityHeaders(headers);
    // Set-Cookie tidak selalu ikut tersalin lewat konstruktor Headers.
    const existing = response.headers.getSetCookie?.() ?? [];
    const copied = headers.getSetCookie?.() ?? [];
    if (existing.length > copied.length) {
      headers.delete("set-cookie");
      for (const cookie of existing) headers.append("set-cookie", cookie);
    }
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  }
  if (!set.headers) set.headers = {};
  const target = set.headers as Record<string, unknown>;
  const headers = new Headers();
  for (const [key, value] of Object.entries(target)) {
    if (Array.isArray(value)) {
      for (const v of value) headers.append(key, String(v));
    } else if (value !== undefined) {
      headers.set(key, String(value));
    }
  }
  applySecurityHeaders(headers);
  for (const key of [
    "content-security-policy-report-only",
    "x-content-type-options",
    "x-frame-options",
    "referrer-policy",
    "permissions-policy",
    ...(isProduction() ? ["strict-transport-security"] : []),
  ]) {
    if (headers.has(key)) target[key] = headers.get(key);
  }
  return undefined;
}

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/**
 * Guard CSRF untuk mutasi /api/* (production saja — dev lewat proxy Vite
 * yang origin-nya beda dengan host backend). Browser mengirim Origin pada
 * POST same-origin; client non-browser (Bruno/test) tidak mengirimnya dan
 * tetap diperbolehkan. Sec-Fetch-Site cross-site selalu ditolak.
 */
export function csrfGuard(request: Request): Response | undefined {
  if (!isProduction()) return undefined;
  if (!MUTATING_METHODS.has(request.method)) return undefined;
  let url: URL;
  try {
    url = new URL(request.url);
  } catch {
    return undefined;
  }
  if (!url.pathname.startsWith("/api/")) return undefined;
  const reject = () =>
    new Response(JSON.stringify({ error: "Permintaan lintas situs ditolak" }), {
      status: 403,
      headers: { "content-type": "application/json" },
    });
  if (request.headers.get("sec-fetch-site") === "cross-site") return reject();
  const origin = request.headers.get("origin");
  if (origin) {
    try {
      if (new URL(origin).host !== url.host) return reject();
    } catch {
      return reject();
    }
  }
  return undefined;
}
