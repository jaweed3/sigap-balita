import { createHash } from "node:crypto";
import type { createApp } from "../../../src/server/app";
import { db } from "../../../src/server/infrastructure/db";
import {
  assert,
  cookieOf,
  insertSessionRow,
  postJson,
  tokenOf,
} from "../scenarioHttp";

export interface SecurityPhaseCtx {
  app: ReturnType<typeof createApp>;
  bidanPw: string;
  kader1Pw: string;
  realPosyanduId: string;
  bidanCookie: string;
  bidanId: string;
}

/** Login production (cookie __Host- + header keamanan), cookie rusak/polos, demo-reset production, guard CSRF. */
export async function checkCookiesAndHeaders(ctx: SecurityPhaseCtx) {
  const { app, bidanPw, realPosyanduId } = ctx;
  // --- Login production: __Host- + atribut lengkap; token hanya hash di DB.
  const login = await postJson(app, "/api/auth/login", {
    username: "bidan",
    password: bidanPw,
  });
  assert(login.status === 200, "login bidan production 200");
  const setCookie = login.headers.get("set-cookie") ?? "";
  assert(setCookie.startsWith("__Host-sid="), "cookie production __Host-sid");
  for (const attr of [
    "; HttpOnly",
    "; Path=/",
    "; SameSite=Lax",
    "; Secure",
    "Max-Age=604800",
  ]) {
    assert(setCookie.includes(attr), `cookie memuat ${attr}`);
  }
  // Security header (Fase 3 ditarik ke Fase 2): CSP enforce + hardening lain (UNIDA-496).
  const cspRo = login.headers.get("content-security-policy") ?? "";
  assert(cspRo.includes("default-src 'self'"), "CSP enforce default-src self");
  assert(
    cspRo.includes("frame-ancestors 'none'"),
    "CSP enforce frame-ancestors none",
  );
  assert(
    login.headers.get("x-content-type-options") === "nosniff",
    "nosniff aktif",
  );
  assert(login.headers.get("x-frame-options") === "DENY", "anti-frame aktif");
  assert(
    (login.headers.get("referrer-policy") ?? "").includes(
      "strict-origin-when-cross-origin",
    ),
    "referrer-policy aktif",
  );
  assert(
    (login.headers.get("strict-transport-security") ?? "").includes(
      "max-age=31536000",
    ),
    "HSTS aktif di production",
  );
  await login.arrayBuffer();
  const bidanCookie = cookieOf(login);
  const bidanToken = tokenOf(bidanCookie);
  const expectedHash = createHash("sha256").update(bidanToken).digest("hex");
  const sessionRows = db.query(`SELECT token_hash FROM sessions`).all() as {
    token_hash: string;
  }[];
  assert(
    sessionRows.some((r) => r.token_hash === expectedHash),
    "DB menyimpan hash token",
  );
  assert(
    !sessionRows.some((r) => r.token_hash === bidanToken),
    "token plaintext tidak ada di DB",
  );

  // --- Cookie rusak: 401, bukan 500.
  const malformed = await app.handle(
    new Request("http://localhost/api/auth/me", {
      headers: { cookie: "__Host-sid=%E0%A4%A" },
    }),
  );
  assert(malformed.status === 401, "cookie rusak -> 401 (bukan 500)");
  await malformed.arrayBuffer();

  // --- Fallback nama cookie polos tetap diterima (dev/kompatibilitas).
  const bidanId = (
    db
      .query(
        `SELECT id FROM users WHERE username = 'bidan' AND posyandu_id = ?`,
      )
      .get(realPosyanduId) as { id: string }
  ).id;
  const manualToken = "token-manual-uji";
  const manualHash = createHash("sha256").update(manualToken).digest("hex");
  const nowIso = new Date().toISOString();
  const tomorrowIso = new Date(Date.now() + 86_400_000).toISOString();
  insertSessionRow(manualToken, bidanId, nowIso, nowIso, tomorrowIso);
  const meManual = await app.handle(
    new Request("http://localhost/api/auth/me", {
      headers: { cookie: `sid=${manualToken}` },
    }),
  );
  // UNIDA-511: production hanya __Host-sid; sid polos ditolak walau
  // tokennya valid (cookie polos bisa ditanam subdomain lain).
  assert(meManual.status === 401, "cookie sid polos ditolak di production");
  await meManual.arrayBuffer();
  const meHost = await app.handle(
    new Request("http://localhost/api/auth/me", {
      headers: { cookie: `__Host-sid=${manualToken}` },
    }),
  );
  assert(meHost.status === 200, "cookie __Host-sid diterima di production");
  await meHost.arrayBuffer();
  db.query(`DELETE FROM sessions WHERE token_hash = ?`).run(manualHash);

  // --- Demo/reset mati di production.
  const reset = await app.handle(
    new Request("http://localhost/api/demo/reset", {
      method: "POST",
      headers: { cookie: bidanCookie },
    }),
  );
  assert(reset.status === 404, "demo/reset production -> 404");
  await reset.arrayBuffer();
  const meAfter = await app.handle(
    new Request("http://localhost/api/auth/me", {
      headers: { cookie: bidanCookie },
    }),
  );
  assert(meAfter.status === 200, "data & sesi utuh sesudah reset ditolak");
  await meAfter.arrayBuffer();

  // --- Fase 3 (ditarik): guard CSRF Origin + header di /health.
  const health = await app.handle(new Request("http://localhost/health"));
  assert(
    health.headers.get("x-content-type-options") === "nosniff",
    "/health membawa nosniff",
  );
  assert(health.status === 200, "/health 200");
  await health.arrayBuffer();
  const csrfEvil = await app.handle(
    new Request("http://localhost/api/agent/run", {
      method: "POST",
      headers: {
        cookie: bidanCookie,
        origin: "https://evil.example",
        "content-type": "application/json",
      },
      body: "{}",
    }),
  );
  assert(csrfEvil.status === 403, "mutasi Origin asing ditolak guard CSRF");
  await csrfEvil.arrayBuffer();
  const csrfSame = await app.handle(
    new Request("http://localhost/api/agent/run", {
      method: "POST",
      headers: {
        cookie: bidanCookie,
        origin: "http://localhost",
        "content-type": "application/json",
      },
      body: "{}",
    }),
  );
  assert(csrfSame.status !== 403, "mutasi same-origin lolos guard CSRF");
  await csrfSame.arrayBuffer();

  ctx.bidanCookie = bidanCookie;
  ctx.bidanId = bidanId;
}
