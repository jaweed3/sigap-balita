import { Elysia } from "elysia";
import { existsSync } from "node:fs";
import { extname, join } from "node:path";
import { nowIso } from "@server/infrastructure/db";
import {
  csrfGuard,
  securityHeadersMapResponse,
} from "@server/infrastructure/securityHeaders";
import { finalizeMapResponse } from "@server/infrastructure/responsePipeline";
import { staticAssetCache } from "@server/infrastructure/staticAssetCache";
import { rateAndBodyGuard } from "@server/infrastructure/rateLimit";
import {
  errorEnvelope,
  validationFields,
} from "@server/infrastructure/errorEnvelope";
import { currentUser } from "@server/infrastructure/session";
import { registerTemplateHeader } from "@server/modules/shared/domain/registerWide";
import { logger } from "@server/infrastructure/logger";
import { authRoutes } from "@server/modules/auth/routes";
import {
  getBaileysNotifier,
  whatsappProviderFromEnv,
} from "@server/adapters/baileysWhatsApp";
import { countQueuedNotSent } from "@server/modules/messages/repository/messages";
import { bidanRoutes } from "@server/modules/bidan/routes";
import { kaderRoutes } from "@server/modules/kader/routes";

const PUBLIC_API_PATHS = new Set([
  "/api/auth/login",
  "/api/auth/demo-login",
  "/api/auth/logout",
  "/api/auth/config",
  "/api/auth/demo-accounts",
]);

/**
 * Auth sebelum validasi body (UNIDA-515): permintaan /api tanpa sesi
 * ditolak 401 di onRequest, sebelum skema Elysia memvalidasi (dan
 * dulu merefleksikan) input pemanggil anonim.
 */
function authBeforeValidationGuard(request: Request): Response | undefined {
  let pathname: string;
  try {
    pathname = new URL(request.url).pathname;
  } catch {
    return undefined;
  }
  if (!pathname.startsWith("/api/") || PUBLIC_API_PATHS.has(pathname)) {
    return undefined;
  }
  if (!currentUser(request.headers)) {
    return errorEnvelope(401, "Belum login");
  }
  return undefined;
}

export function createApp() {
  const app = new Elysia()
    // Satu mapResponse gabungan inline (kompresi + security header ke
    // hasil akhir, UNIDA-496): berlaku untuk semua route berikutnya
    // termasuk sub-plugin (auth/bidan/kader) dan respons statis.
    .mapResponse(finalizeMapResponse)
    .onRequest((ctx) => {
      if (ctx.request.method === "OPTIONS") {
        const res = new Response(null, { status: 204 });
        securityHeadersMapResponse({ response: res, set: {} });
        return res;
      }
      const rejected =
        csrfGuard(ctx.request) ??
        authBeforeValidationGuard(ctx.request) ??
        rateAndBodyGuard(ctx);
      if (rejected) {
        // Respons short-circuit onRequest tidak melewati mapResponse:
        // tempel security header manual (UNIDA-496/515).
        securityHeadersMapResponse({ response: rejected, set: {} });
      }
      return rejected;
    })
    .onError(({ code, error, request, set }) => {
      // Envelope seragam (UNIDA-515): validasi tidak merefleksikan input,
      // parse/404 tidak lagi teks polos.
      if (code === "VALIDATION") {
        return errorEnvelope(422, "Data yang dikirim tidak valid", {
          fields: validationFields(error),
        });
      }
      if (code === "PARSE") {
        return errorEnvelope(
          400,
          "Isi permintaan tidak bisa dibaca. Periksa format data lalu coba lagi.",
          { code: "PARSE_ERROR" },
        );
      }
      if (code === "NOT_FOUND") {
        return errorEnvelope(404, "Tidak ditemukan");
      }
      const err = error as { status?: unknown; message?: unknown };
      const status = typeof err?.status === "number" ? err.status : NaN;
      if (
        Number.isInteger(status) &&
        status >= 400 &&
        status <= 499 &&
        typeof err?.message === "string" &&
        err.message
      ) {
        return errorEnvelope(status, err.message);
      }
      logger.error(
        { err: error, path: new URL(request.url).pathname },
        "[http] error tak tertangani",
      );
      void set;
      return errorEnvelope(500, "Terjadi kesalahan di server");
    })
    // Liveness: proses hidup. Status WhatsApp dilaporkan apa adanya
    // (UNIDA-497) — /health tetap 200 walau WA mati agar deploy tidak
    // restart-loop, tetapi bidang whatsapp tidak lagi menyembunyikannya.
    .get("/health", () => {
      const provider = whatsappProviderFromEnv();
      return {
        ok: true,
        ts: nowIso(),
        whatsapp:
          provider === "baileys"
            ? {
                provider,
                status: getBaileysNotifier().getStatus().status,
                queued_not_sent: countQueuedNotSent(),
              }
            : { provider, status: "simulated", queued_not_sent: 0 },
      };
    })
    // Readiness jujur: siap melayani kirim WA hanya bila provider
    // simulasi (demo) atau Baileys benar-benar connected.
    .get("/ready", ({ set }) => {
      const provider = whatsappProviderFromEnv();
      if (provider !== "baileys") {
        return { ok: true, whatsapp: { provider, status: "simulated" } };
      }
      const status = getBaileysNotifier().getStatus().status;
      const queued = countQueuedNotSent();
      if (status !== "connected") set.status = 503;
      return {
        ok: status === "connected",
        whatsapp: { provider, status, queued_not_sent: queued },
      };
    })
    .use(authRoutes)
    .use(bidanRoutes)
    .use(kaderRoutes);

  // Produksi: sajikan build SolidJS dari origin yang sama.
  // File dibaca eksplisit (bukan Bun.file) agar tidak ada header Content-Range
  // yang membuat browser menolak stylesheet.
  if (existsSync("dist/client/index.html")) {
    const mime: Record<string, string> = {
      ".html": "text/html; charset=utf-8",
      ".js": "text/javascript; charset=utf-8",
      ".css": "text/css; charset=utf-8",
      ".svg": "image/svg+xml",
      ".png": "image/png",
      ".jpg": "image/jpeg",
      ".webp": "image/webp",
      ".mp3": "audio/mpeg",
      ".m4a": "audio/mp4",
      ".ogg": "audio/ogg",
      ".wav": "audio/wav",
      ".csv": "text/csv; charset=utf-8",
      ".ico": "image/x-icon",
      ".webmanifest": "application/manifest+json",
    };
    // Aset statis lewat cache in-memory (UNIDA-520): baca file +
    // kompresi brotli/gzip tidak diulang per request; varian
    // terkompresi sudah ber-Content-Encoding sehingga mapResponse
    // melewatinya, security header tetap ditempel pipeline.
    const serveStatic = (
      filePath: string,
      contentType: string,
      cacheControl: string,
      acceptEncoding: string,
    ): Response | null => {
      const asset = staticAssetCache.serve(
        filePath,
        contentType,
        acceptEncoding,
      );
      if (!asset) return null;
      const headers: Record<string, string> = {
        "content-type": contentType,
        "cache-control": cacheControl,
      };
      if (asset.encoding) {
        headers["content-encoding"] = asset.encoding;
        headers.vary = "Accept-Encoding";
      }
      // Buffer Node adalah BodyInit valid di Bun; tipe DOM lib lebih sempit.
      return new Response(asset.body as unknown as BodyInit, { headers });
    };
    app
      .get("/assets/*", ({ path, headers }) => {
        const filePath = join("dist/client", path);
        const contentType =
          mime[extname(filePath)] ?? "application/octet-stream";
        return (
          serveStatic(
            filePath,
            contentType,
            "public, max-age=31536000, immutable",
            headers["accept-encoding"] ?? "",
          ) ?? new Response("Not found", { status: 404 })
        );
      })
      // Template register digenerate untuk tahun berjalan supaya kolom
      // bb_YYYY_MM selalu cocok dengan siklus yang sedang berjalan.
      .get("/template-register.csv", () => {
        const headers = registerTemplateHeader(new Date().getFullYear());
        return new Response(`${headers.join(",")}\n`, {
          headers: {
            "content-type": "text/csv; charset=utf-8",
            "content-disposition":
              'attachment; filename="template-register.csv"',
            "cache-control": "no-cache",
          },
        });
      })
      .get("*", ({ path, set, headers }) => {
        if (
          path.startsWith("/api/") ||
          path === "/health" ||
          path === "/ready"
        ) {
          void set;
          return errorEnvelope(404, "Tidak ditemukan");
        }
        // Aset publik di root dist (mis. /mascot-loading.webp untuk fallback
        // pra-JS) disajikan apa adanya, bukan jatuh ke fallback SPA.
        const ext = extname(path);
        if (mime[ext]) {
          const served = serveStatic(
            join("dist/client", path),
            mime[ext],
            // Audio onboarding jarang berubah; cache sehari penuh
            // mengurangi unduhan ulang antar sesi kunjungan.
            path.startsWith("/audio/")
              ? "public, max-age=86400"
              : "public, max-age=3600",
            headers["accept-encoding"] ?? "",
          );
          if (served) return served;
          // bukan file statis — lanjut ke fallback SPA di bawah
        }
        return (
          serveStatic(
            "dist/client/index.html",
            "text/html; charset=utf-8",
            "no-cache",
            headers["accept-encoding"] ?? "",
          ) ?? new Response("Not found", { status: 404 })
        );
      });
  } else {
    // Tanpa build frontend, server tetap menyala untuk API — tapi jangan
    // biarkan "/" membalas 404 kosong yang terlihat seperti bug route.
    // Beri tahu operator lewat log (sekali per proses) dan pesan jelas
    // di respons non-API supaya sebabnya langsung terbaca di browser.
    if (!warnedMissingDist) {
      warnedMissingDist = true;
      logger.warn(
        "dist/client/index.html tidak ditemukan — frontend belum di-build. " +
          "Jalankan `bun run build` (atau `bun run dev:web` untuk mode pengembangan). " +
          "API tetap berjalan di /api dan /health.",
      );
    }
    app.get("*", ({ path, set }) => {
      if (path.startsWith("/api/") || path === "/health" || path === "/ready") {
        void set;
        return errorEnvelope(404, "Tidak ditemukan");
      }
      set.status = 503;
      return new Response(
        "Frontend SigapBalita belum di-build. Jalankan `bun run build` " +
          "lalu muat ulang halaman ini (API tetap tersedia di /api).",
        {
          status: 503,
          headers: { "content-type": "text/plain;charset=utf-8" },
        },
      );
    });
  }

  return app;
}

let warnedMissingDist = false;

export type App = ReturnType<typeof createApp>;
