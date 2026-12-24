import { currentUser } from "./session";
import { peerAddressOf, resolveClientIp } from "./clientIp";
import { errorEnvelope } from "./errorEnvelope";

/**
 * Rate limit + body limit global (UNIDA-509). Fixed-window in-memory
 * per identitas (user sesi, atau IP untuk anonim): cukup untuk
 * single-instance SQLite; counter login persisten tetap di authThrottle.
 * Endpoint mahal (agen/impor/dispatch/WA) punya kuota lebih ketat.
 */
interface Window {
  count: number;
  resetAt: number;
}

const windows = new Map<string, Window>();

export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  now: number = Date.now(),
): { allowed: boolean; retryAfterSec: number } {
  if (windows.size > 10_000) {
    for (const [k, w] of windows) if (w.resetAt <= now) windows.delete(k);
  }
  const existing = windows.get(key);
  if (!existing || existing.resetAt <= now) {
    windows.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSec: 0 };
  }
  existing.count++;
  if (existing.count > limit) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }
  return { allowed: true, retryAfterSec: 0 };
}

/** Hanya untuk test: kosongkan semua jendela. */
export function resetRateLimits(): void {
  windows.clear();
}

const MINUTE = 60 * 1000;
/** Kuota per menit per identitas untuk endpoint mahal (POST). */
const EXPENSIVE: { pattern: RegExp; limit: number; label: string }[] = [
  { pattern: /^\/api\/agent\/run$/, limit: 6, label: "agent-run" },
  { pattern: /^\/api\/agent\/ask$/, limit: 30, label: "agent-ask" },
  { pattern: /^\/api\/imports$/, limit: 10, label: "imports" },
  {
    pattern:
      /^\/api\/(cycles\/[^/]+\/dispatch|(tasks\/[^/]+\/(approve-dispatch|followup)|kader\/tasks\/[^/]+\/parent-message)|pre-reminders|children\/register-invite.*|whatsapp\/(connect|disconnect|inbound))$/,
    limit: 30,
    label: "dispatch-wa",
  },
  {
    pattern: /^\/api\/auth\/(login|demo-login)$/,
    limit: 30,
    label: "auth",
  },
];
const GLOBAL_LIMIT_PER_MINUTE = 900;

/** Batas body: impor multipart besar, JSON lain kecil. */
export const IMPORT_BODY_LIMIT_BYTES = 21 * 1024 * 1024;
export const JSON_BODY_LIMIT_BYTES = 1024 * 1024;

function jsonError(status: number, message: string, retryAfterSec?: number) {
  const res = errorEnvelope(status, message);
  if (retryAfterSec) res.headers.set("retry-after", String(retryAfterSec));
  return res;
}

/**
 * Guard onRequest: body limit dari Content-Length + rate limit global
 * dan kuota endpoint mahal. Transport cap absolut dipasang juga di
 * listen (maxRequestBodySize) untuk body chunked tanpa Content-Length.
 */
export function rateAndBodyGuard(ctx: {
  request: Request;
  server?: unknown;
}): Response | undefined {
  const { request } = ctx;
  let pathname: string;
  try {
    pathname = new URL(request.url).pathname;
  } catch {
    return undefined;
  }
  if (!pathname.startsWith("/api/")) return undefined;

  const contentLength = Number(request.headers.get("content-length") ?? 0);
  const bodyLimit =
    pathname === "/api/imports"
      ? IMPORT_BODY_LIMIT_BYTES
      : JSON_BODY_LIMIT_BYTES;
  if (Number.isFinite(contentLength) && contentLength > bodyLimit) {
    return jsonError(
      413,
      pathname === "/api/imports"
        ? "File impor terlalu besar. Kecilkan file atau bagi per periode."
        : "Isi permintaan terlalu besar.",
    );
  }

  const user = currentUser(request.headers);
  const identity = user
    ? `user:${user.id}`
    : `ip:${resolveClientIp(
        Object.fromEntries(request.headers.entries()),
        peerAddressOf(ctx),
      )}`;
  const global = checkRateLimit(
    `global:${identity}`,
    GLOBAL_LIMIT_PER_MINUTE,
    MINUTE,
  );
  if (!global.allowed) {
    return jsonError(
      429,
      "Terlalu banyak permintaan. Coba lagi sebentar lagi.",
      global.retryAfterSec,
    );
  }
  if (request.method === "POST") {
    for (const rule of EXPENSIVE) {
      if (!rule.pattern.test(pathname)) continue;
      const check = checkRateLimit(
        `${rule.label}:${identity}`,
        rule.limit,
        MINUTE,
      );
      if (!check.allowed) {
        return jsonError(
          429,
          "Terlalu sering menjalankan aksi ini. Tunggu sebentar lalu coba lagi.",
          check.retryAfterSec,
        );
      }
      break;
    }
  }
  return undefined;
}
