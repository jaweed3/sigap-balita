import { Elysia } from "elysia";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join } from "node:path";
import { nowIso } from "./infrastructure/db";
import { authRoutes } from "./http/auth.routes";
import { bidanRoutes } from "./http/bidan.routes";
import { kaderRoutes } from "./http/kader.routes";

export function createApp() {
  const app = new Elysia()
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
      ".csv": "text/csv; charset=utf-8",
      ".ico": "image/x-icon",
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
                  "cache-control": "public, max-age=3600",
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
  }

  return app;
}

export type App = ReturnType<typeof createApp>;
