import { afterAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { brotliDecompressSync, gunzipSync } from "node:zlib";
import { finalizeMapResponse } from "../src/server/infrastructure/responsePipeline";
import { createStaticAssetCache } from "../src/server/infrastructure/staticAssetCache";

/**
 * UNIDA-520: aset statis tidak dibaca/dikompresi ulang per request;
 * respons kedua identik, invalidasi mtime/size, header keamanan +
 * encoding tetap benar lewat pipeline.
 */
const dir = mkdtempSync(join(tmpdir(), "sigap-static-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const JS = "text/javascript; charset=utf-8";
const bigJs = `console.log("sigap");\n`.repeat(400); // > 2 KB

function write(name: string, content: string | Buffer): string {
  const path = join(dir, name);
  writeFileSync(path, content);
  return path;
}

describe("staticAssetCache (UNIDA-520)", () => {
  test("respons kedua identik (buffer sama, tanpa baca/kompresi ulang)", () => {
    const cache = createStaticAssetCache();
    const path = write("app.js", bigJs);
    const first = cache.serve(path, JS, "br, gzip");
    const second = cache.serve(path, JS, "br, gzip");
    expect(first?.encoding).toBe("br");
    expect(second?.body).toBe(first?.body as Buffer);
    expect(brotliDecompressSync(second!.body).toString()).toBe(bigJs);
  });

  test("gzip dipilih bila br tidak diterima; tanpa accept-encoding identity", () => {
    const cache = createStaticAssetCache();
    const path = write("app2.js", bigJs);
    const gz = cache.serve(path, JS, "gzip");
    expect(gz?.encoding).toBe("gzip");
    expect(gunzipSync(gz!.body).toString()).toBe(bigJs);
    const plain = cache.serve(path, JS, "");
    expect(plain?.encoding).toBeNull();
    expect(plain?.body.toString()).toBe(bigJs);
  });

  test("file kecil dan non-teks tidak dikompresi", () => {
    const cache = createStaticAssetCache();
    const small = write("small.js", "console.log(1);");
    expect(cache.serve(small, JS, "br")?.encoding).toBeNull();
    const png = write("img.png", Buffer.alloc(8192, 7));
    const served = cache.serve(png, "image/png", "br, gzip");
    expect(served?.encoding).toBeNull();
    expect(served?.body.length).toBe(8192);
  });

  test("invalidasi: file berubah (size+mtime) langsung tersaji baru", () => {
    const cache = createStaticAssetCache();
    const path = write("index.html", `<html>${"a".repeat(3000)}</html>`);
    const before = cache.serve(path, "text/html; charset=utf-8", "br");
    const next = `<html>${"b".repeat(4000)}</html>`;
    writeFileSync(path, next);
    const later = new Date(Date.now() + 5000);
    utimesSync(path, later, later);
    const after = cache.serve(path, "text/html; charset=utf-8", "br");
    expect(after?.body).not.toBe(before?.body as Buffer);
    expect(brotliDecompressSync(after!.body).toString()).toBe(next);
  });

  test("bukan file -> null (pemanggil putuskan 404/fallback)", () => {
    const cache = createStaticAssetCache();
    expect(cache.serve(join(dir, "tidak-ada.js"), JS, "br")).toBeNull();
    expect(cache.serve(dir, JS, "br")).toBeNull();
  });

  test("batas total cache: entri tertua tereviksi", () => {
    const cache = createStaticAssetCache({
      maxTotalBytes: 6000,
      maxFileBytes: 100_000,
    });
    const a = write("a.js", "a".repeat(4000));
    const b = write("b.js", "b".repeat(4000));
    cache.serve(a, JS, "");
    cache.serve(b, JS, "");
    expect(cache.stats().totalBytes).toBeLessThanOrEqual(6000);
    expect(cache.stats().entries).toBe(1);
  });

  test("file di atas batas per-file tidak masuk cache", () => {
    const cache = createStaticAssetCache({ maxFileBytes: 1000 });
    const path = write("audio.mp3", Buffer.alloc(5000, 3));
    const served = cache.serve(path, "audio/mpeg", "br");
    expect(served?.body.length).toBe(5000);
    expect(cache.stats().entries).toBe(0);
  });

  test("pipeline: respons statis terkompresi tetap ber-header keamanan", async () => {
    const cache = createStaticAssetCache();
    const path = write("bundle.js", bigJs);
    const asset = cache.serve(path, JS, "br, gzip");
    const res = new Response(asset!.body as unknown as BodyInit, {
      headers: {
        "content-type": JS,
        "content-encoding": asset!.encoding as string,
        vary: "Accept-Encoding",
        "cache-control": "public, max-age=31536000, immutable",
      },
    });
    const out = await finalizeMapResponse({
      response: res,
      request: new Request("http://localhost/assets/bundle.js", {
        headers: { "accept-encoding": "br, gzip" },
      }),
      set: { headers: {} },
    });
    const finalRes = out instanceof Response ? out : res;
    expect(finalRes.headers.get("content-encoding")).toBe("br");
    expect(finalRes.headers.get("x-content-type-options")).toBe("nosniff");
    expect(finalRes.headers.get("x-frame-options")).toBe("DENY");
    expect(finalRes.headers.get("content-security-policy")).toContain(
      "default-src 'self'",
    );
    expect(finalRes.headers.get("cache-control")).toContain("immutable");
  });
});
