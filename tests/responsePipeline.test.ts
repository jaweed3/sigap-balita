import { describe, expect, test } from "bun:test";
import { finalizeMapResponse } from "../src/server/infrastructure/responsePipeline";

/**
 * UNIDA-496: security header wajib ada di SEMUA respons, termasuk yang
 * terkompresi (>=2 KB) dan respons statis Response utuh. CSP enforce,
 * bukan report-only.
 */
const SECURITY_HEADERS = [
  "content-security-policy",
  "x-content-type-options",
  "x-frame-options",
  "referrer-policy",
  "permissions-policy",
] as const;

function expectSecurityHeaders(headers: Headers) {
  for (const name of SECURITY_HEADERS) {
    expect(headers.get(name), name).toBeTruthy();
  }
  expect(headers.get("content-security-policy")).toContain(
    "default-src 'self'",
  );
  expect(headers.get("content-security-policy-report-only")).toBeNull();
  expect(headers.get("x-frame-options")).toBe("DENY");
  expect(headers.get("x-content-type-options")).toBe("nosniff");
}

function ctx(response: unknown, acceptEncoding = "br, gzip") {
  return {
    response,
    request: new Request("http://localhost/", {
      headers: { "accept-encoding": acceptEncoding },
    }),
    set: { headers: {} as Record<string, unknown> },
  };
}

describe("finalizeMapResponse (UNIDA-496)", () => {
  test("HTML besar terkompresi tetap membawa security header + HSTS production", async () => {
    const prev = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    try {
      const html = `<!doctype html><html><body>${"<p>SigapBalita</p>".repeat(400)}</body></html>`;
      const out = await finalizeMapResponse(
        ctx(
          new Response(html, {
            headers: { "content-type": "text/html; charset=utf-8" },
          }),
        ),
      );
      expect(out).toBeInstanceOf(Response);
      const res = out as Response;
      expect(res.headers.get("content-encoding")).toBe("br");
      expectSecurityHeaders(res.headers);
      expect(res.headers.get("strict-transport-security")).toContain(
        "max-age=31536000",
      );
    } finally {
      if (prev === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = prev;
    }
  });

  test("JSON besar (objek) terkompresi tetap membawa security header", async () => {
    const body = { items: Array.from({ length: 500 }, (_, i) => ({ i })) };
    const out = await finalizeMapResponse(ctx(body));
    expect(out).toBeInstanceOf(Response);
    const res = out as Response;
    expect(res.headers.get("content-encoding")).toBeTruthy();
    expectSecurityHeaders(res.headers);
  });

  test("respons kecil tidak terkompresi: header ditulis ke set.headers", async () => {
    const c = ctx({ ok: true });
    const out = await finalizeMapResponse(c);
    expect(out).toBeUndefined();
    for (const name of SECURITY_HEADERS) {
      expect(String(c.set.headers[name] ?? ""), name).toBeTruthy();
    }
  });

  test("respons statis kecil (Response utuh) ditempeli header", async () => {
    const res = new Response("body{}", {
      headers: { "content-type": "text/css; charset=utf-8" },
    });
    const out = await finalizeMapResponse(ctx(res));
    const finalRes = out instanceof Response ? out : res;
    expectSecurityHeaders(finalRes.headers);
  });

  test("404 Response utuh tetap membawa security header", async () => {
    const res = new Response(JSON.stringify({ error: "Tidak ditemukan" }), {
      status: 404,
      headers: { "content-type": "application/json" },
    });
    const out = await finalizeMapResponse(ctx(res));
    const finalRes = out instanceof Response ? out : res;
    expect(finalRes.status).toBe(404);
    expectSecurityHeaders(finalRes.headers);
  });
});
