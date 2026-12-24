import { Elysia } from "elysia";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join } from "node:path";
import { nowIso } from "@server/infrastructure/db";
import { compressMapResponse } from "@server/infrastructure/compression";
import {
  csrfGuard,
  securityHeadersMapResponse,
} from "@server/infrastructure/securityHeaders";
import { registerTemplateHeader } from "@server/modules/shared/domain/registerWide";
import { logger } from "@server/infrastructure/logger";
import { authRoutes } from "@server/modules/auth/routes";
import { bidanRoutes } from "@server/modules/bidan/routes";
import { kaderRoutes } from "@server/modules/kader/routes";

export function createApp() {
  const app = new Elysia()
    // Kompresi dipasang pertama & inline: berlaku untuk semua route
    // berikutnya termasuk sub-plugin (auth/bidan/kader).
    .mapResponse(compressMapResponse)
    .mapResponse(securityHeadersMapResponse)
    .onRequest(({ request }) => csrfGuard(request))
    .onError(({ code, error, request, set }) => {
      // Validasi/parse/404 tetap memakai respons default Elysia (perilaku lama).
      if (code === "VALIDATION" || code === "PARSE" || code === "NOT_FOUND") {
        return undefined;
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
        set.status = status;
        return { error: err.message };
      }
      logger.error(
        { err: error, path: new URL(request.url).pathname },
        "[http] error tak tertangani",
      );
      set.status = 500;
      return { error: "Terjadi kesalahan di server" };
    })
    .get("/health", () => ({ ok: true, ts: nowIso() }))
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
    app
      .get("/assets/*", ({ path }) => {
        const filePath = join("dist/client", path);
        if (!existsSync(filePath))
          return new Response("Not found", { status: 404 });
        return new Response(readFileSync(filePath), {
          headers: {
            "content-type":
              mime[extname(filePath)] ?? "application/octet-stream",
            "cache-control": "public, max-age=31536000, immutable",
          },
        });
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
      .get("*", ({ path, set }) => {
        if (path.startsWith("/api/") || path === "/health") {
          set.status = 404;
          return { error: "Tidak ditemukan" };
        }
        // Aset publik di root dist (mis. /mascot-loading.webp untuk fallback
        // pra-JS) disajikan apa adanya, bukan jatuh ke fallback SPA.
        const ext = extname(path);
        if (mime[ext]) {
          const filePath = join("dist/client", path);
          try {
            if (statSync(filePath).isFile()) {
              return new Response(readFileSync(filePath), {
                headers: {
                  "content-type": mime[ext],
                  // Audio onboarding jarang berubah; cache sehari penuh
                  // mengurangi unduhan ulang antar sesi kunjungan.
                  "cache-control": path.startsWith("/audio/")
                    ? "public, max-age=86400"
                    : "public, max-age=3600",
                },
              });
            }
          } catch {
            // bukan file statis — lanjut ke fallback SPA di bawah
          }
        }
        return new Response(readFileSync("dist/client/index.html"), {
          headers: {
            "content-type": "text/html; charset=utf-8",
            "cache-control": "no-cache",
          },
        });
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
      if (path.startsWith("/api/") || path === "/health") {
        set.status = 404;
        return { error: "Tidak ditemukan" };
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
