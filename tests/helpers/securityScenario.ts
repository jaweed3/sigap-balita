import { spawnSync } from "node:child_process";
import { resetAndSeed } from "../../src/server/services/seedService";
import { createRealPosyanduWithAdmin } from "../../src/server/services/bootstrapAdmin";
import { insertUser } from "../../src/server/repositories/users";
import { createApp } from "../../src/server/app";
import {
  db,
  nowIso as dbNowIso,
  uuid,
} from "../../src/server/infrastructure/db";
import { uploadImportForBidan } from "../../src/server/services/importApiService";
import { findUserByUsername } from "../../src/server/repositories/users";
import { assert, cookieOf, meStatus, postJson } from "./scenarioHttp";
import {
  checkCookiesAndHeaders,
  type SecurityPhaseCtx,
} from "./securityScenario/phaseCookies";
import { checkSessionIdleAndCap } from "./securityScenario/phaseSessions";

/**
 * Skenario Fase 0+1 hardening (subprocess DB temp + NODE_ENV=production):
 * cookie __Host- + hash token di DB, cookie rusak -> 401 (bukan 500),
 * demo/reset mati di production, paksa-ganti sandi ditegakkan untuk
 * akun ber-flag tapi /me & change-password tetap boleh, rotasi token
 * saat ganti sandi, idle timeout 48 jam + sliding touch, cap 5 sesi.
 */
async function main(): Promise<void> {
  const bidanPw = process.env.TEST_BIDAN_PASSWORD ?? "";
  const kader1Pw = process.env.TEST_KADER1_PASSWORD ?? "";
  assert(bidanPw.length >= 8 && kader1Pw.length >= 8, "env sandi uji terisi");

  await resetAndSeed();
  // Akun production yang diuji adalah workspace ASLI hasil bootstrap
  // (akun demo ditolak di login production sejak pemisahan demo/asli).
  const { posyanduId: realPosyanduId } = await createRealPosyanduWithAdmin({
    posyanduName: "Posyandu Uji Production",
    username: "bidan",
    email: "bidan@posyandu.id",
    password: bidanPw,
  });
  const kader2Pw = process.env.TEST_KADER2_PASSWORD ?? kader1Pw;
  const now = dbNowIso();
  for (const [name, pw] of [
    ["kader1", kader1Pw],
    ["kader2", kader2Pw],
  ] as const) {
    insertUser({
      id: uuid(),
      posyandu_id: realPosyanduId,
      role: "KADER",
      display_name: `Kader Uji ${name}`,
      username: name,
      email: `${name}@posyandu.id`,
      password_hash: await Bun.password.hash(pw),
      phone_pseudonym: null,
      created_at: now,
      updated_at: now,
    });
  }
  const app = createApp();

  // Sandi dari env: tidak ada flag paksa-ganti (akun asli maupun demo).
  const flags = db
    .query(`SELECT must_change_password FROM users WHERE posyandu_id = ?`)
    .all(realPosyanduId) as { must_change_password: number }[];
  assert(
    flags.length === 3 && flags.every((f) => f.must_change_password === 0),
    "akun env tidak ber-flag must_change",
  );

  const ctx: SecurityPhaseCtx = {
    app,
    bidanPw,
    kader1Pw,
    realPosyanduId,
    bidanCookie: "",
    bidanId: "",
  };
  await checkCookiesAndHeaders(ctx);
  await checkSessionIdleAndCap(ctx);
  // --- Paksa ganti sandi: endpoint lain 403, /me & change-password boleh.
  const kLogin = await postJson(app, "/api/auth/login", {
    username: "kader1",
    password: kader1Pw,
  });
  assert(kLogin.status === 200, "login kader1 200");
  const kaderCookie = cookieOf(kLogin);
  await kLogin.arrayBuffer();
  const summaryOk = await app.handle(
    new Request("http://localhost/api/kader/summary", {
      headers: { cookie: kaderCookie },
    }),
  );
  assert(summaryOk.status === 200, "summary kader sebelum flag -> 200");
  await summaryOk.arrayBuffer();

  db.query(
    `UPDATE users SET must_change_password = 1 WHERE username = 'kader1' AND posyandu_id = ?`,
  ).run(realPosyanduId);
  const summaryBlocked = await app.handle(
    new Request("http://localhost/api/kader/summary", {
      headers: { cookie: kaderCookie },
    }),
  );
  assert(summaryBlocked.status === 403, "summary kader ber-flag -> 403");
  await summaryBlocked.arrayBuffer();

  const meFlagged = await app.handle(
    new Request("http://localhost/api/auth/me", {
      headers: { cookie: kaderCookie },
    }),
  );
  assert(meFlagged.status === 200, "/me tetap boleh saat ber-flag");
  const meBody = (await meFlagged.json()) as {
    user: { must_change_password?: boolean };
  };
  assert(
    meBody.user.must_change_password === true,
    "/me melaporkan must_change_password",
  );

  const changed = await postJson(
    app,
    "/api/auth/change-password",
    { current_password: kader1Pw, new_password: "kader1-baru-123" },
    kaderCookie,
  );
  assert(changed.status === 200, "change-password tetap boleh saat ber-flag");
  const rotatedKaderCookie = cookieOf(changed);
  assert(
    rotatedKaderCookie.startsWith("__Host-sid=") &&
      rotatedKaderCookie !== kaderCookie,
    "rotasi menerbitkan token baru",
  );
  await changed.arrayBuffer();
  assert(
    (await meStatus(app, kaderCookie)) === 401,
    "token kader lama dicabut sesudah rotasi",
  );
  const flagAfter = db
    .query(
      `SELECT must_change_password FROM users WHERE username = 'kader1' AND posyandu_id = ?`,
    )
    .get(realPosyanduId) as { must_change_password: number };
  assert(
    flagAfter.must_change_password === 0,
    "flag lepas sesudah ganti sandi",
  );

  const summaryAfter = await app.handle(
    new Request("http://localhost/api/kader/summary", {
      headers: { cookie: rotatedKaderCookie },
    }),
  );
  assert(summaryAfter.status === 200, "summary kader sesudah ganti -> 200");
  await summaryAfter.arrayBuffer();

  // --- Logout: cookie clear atributnya cermin cookie sesi; sesi mati.
  const logout = await app.handle(
    new Request("http://localhost/api/auth/logout", {
      method: "POST",
      headers: { cookie: rotatedKaderCookie },
    }),
  );
  const clearCookie = logout.headers.get("set-cookie") ?? "";
  assert(clearCookie.startsWith("__Host-sid=;"), "clear cookie __Host-sid");
  assert(clearCookie.includes("Max-Age=0"), "clear cookie Max-Age=0");
  assert(clearCookie.includes("; Secure"), "clear cookie Secure");
  assert(clearCookie.includes("; SameSite=Lax"), "clear cookie SameSite=Lax");
  await logout.arrayBuffer();
  const meKader = await app.handle(
    new Request("http://localhost/api/auth/me", {
      headers: { cookie: rotatedKaderCookie },
    }),
  );
  assert(meKader.status === 401, "sesi kader mati sesudah logout");
  await meKader.arrayBuffer();

  // --- Fase 4: file impor berlebih ditolak service (413) dan route (422/413).
  const bidanRow = findUserByUsername("bidan");
  if (!bidanRow) throw new Error("akun bidan skenario tidak ada");
  let oversizeStatus = 0;
  try {
    await uploadImportForBidan(bidanRow, {
      period: "2026-12",
      registerCsv: new ArrayBuffer(11 * 1024 * 1024),
    });
  } catch (e) {
    oversizeStatus = (e as { status?: number }).status ?? 0;
  }
  assert(oversizeStatus === 413, "file impor 11 MB ditolak service dengan 413");
  const bigForm = new FormData();
  bigForm.set("period", "2026-12");
  bigForm.set(
    "children",
    new File([new Uint8Array(11 * 1024 * 1024)], "children.csv"),
  );
  const oversizeRoute = await app.handle(
    new Request("http://localhost/api/imports", {
      method: "POST",
      headers: { cookie: ctx.bidanCookie },
      body: bigForm,
    }),
  );
  assert(
    oversizeRoute.status === 422 || oversizeRoute.status === 413,
    `route menolak file 11 MB (status ${oversizeRoute.status})`,
  );
  await oversizeRoute.arrayBuffer();

  // --- Fase 2: body auth terbatas + lockout persisten lintas proses.
  const longUsername = await postJson(app, "/api/auth/login", {
    username: "x".repeat(300),
    password: "apa-saja-123",
  });
  assert(
    longUsername.status === 422,
    "username >254 karakter ditolak validasi",
  );
  await longUsername.arrayBuffer();

  for (let i = 0; i < 5; i++) {
    const wrong = await postJson(app, "/api/auth/login", {
      username: "bidan",
      password: "salah-terus-uji",
    });
    assert(wrong.status === 401, `login salah ke-${i + 1} → 401`);
    await wrong.arrayBuffer();
  }
  const lockedHere = await postJson(app, "/api/auth/login", {
    username: "bidan",
    password: bidanPw,
  });
  assert(lockedHere.status === 429, "login ke-6 terkunci → 429");
  await lockedHere.arrayBuffer();

  // Proses anak baru membaca DB yang sama: kunci harus bertahan (bukan memori).
  const child = spawnSync(
    process.execPath,
    [
      "-e",
      `(async () => { const { login } = await import("./src/server/services/authService.ts"); const r = await login("bidan", process.env.TEST_BIDAN_PASSWORD ?? "", { ip: "unknown" }); console.log("CHILD_LOGIN", r.ok ? "ok" : r.reason); })()`,
    ],
    { cwd: process.cwd(), env: process.env, encoding: "utf8", timeout: 60_000 },
  );
  assert(
    (child.stdout ?? "").includes("CHILD_LOGIN locked"),
    `lockout bertahan lintas proses (stdout: ${(child.stdout ?? "").slice(0, 120)} stderr: ${(child.stderr ?? "").slice(0, 200)})`,
  );

  process.stdout.write("SCENARIO-OK\n");
}

await main();
