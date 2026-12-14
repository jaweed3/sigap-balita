import { resetAndSeed } from "../../src/server/services/seedService";
import { createApp } from "../../src/server/app";

/**
 * Skenario integrasi auth (subprocess DB temp, pola readPathScenario):
 * lockout login setelah 5 kegagalan, lalu ganti kata sandi — sesi peminta
 * tetap hidup, sesi lain diputus, login lama ditolak, login baru diterima.
 */
function assert(cond: boolean, label: string): void {
  if (!cond) throw new Error(`ASSERT GAGAL: ${label}`);
}

async function postJson(
  app: ReturnType<typeof createApp>,
  path: string,
  body: Record<string, string>,
  cookie?: string,
): Promise<Response> {
  return app.handle(
    new Request(`http://localhost${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(cookie ? { cookie } : {}),
      },
      body: JSON.stringify(body),
    }),
  );
}

function cookieOf(res: Response): string {
  return (res.headers.get("set-cookie") ?? "").split(";")[0];
}

async function main(): Promise<void> {
  await resetAndSeed();
  const app = createApp();

  // --- Lockout: 5x salah untuk kader2 → percobaan ke-6 (bahkan dengan
  // kata sandi benar) dibalas 429 + Retry-After.
  for (let i = 1; i <= 5; i++) {
    const wrong = await postJson(app, "/api/auth/login", {
      username: "kader2",
      password: "salah-terus",
    });
    assert(wrong.status === 401, `login kader2 salah ke-${i} → 401`);
    await wrong.arrayBuffer();
  }
  const locked = await postJson(app, "/api/auth/login", {
    username: "kader2",
    password: "demo1234",
  });
  assert(locked.status === 429, "login kader2 ke-6 terkunci → 429");
  assert(
    Number(locked.headers.get("retry-after") ?? 0) > 0,
    "429 membawa Retry-After",
  );
  await locked.arrayBuffer();

  // --- Dua sesi bidan: yang satu akan mengganti kata sandi.
  const login1 = await postJson(app, "/api/auth/login", {
    username: "bidan",
    password: "demo1234",
  });
  assert(login1.status === 200, "login bidan sesi-1 200");
  const cookie1 = cookieOf(login1);
  assert(cookie1.length > 0, "cookie sesi-1 terbit");
  const login2 = await postJson(app, "/api/auth/login", {
    username: "bidan",
    password: "demo1234",
  });
  assert(login2.status === 200, "login bidan sesi-2 200");
  const cookie2 = cookieOf(login2);

  // --- Ganti kata sandi: tanpa login ditolak, sandi lama salah ditolak,
  // sandi baru terlalu pendek ditolak.
  const anon = await postJson(app, "/api/auth/change-password", {
    current_password: "demo1234",
    new_password: "baru-rahasia-123",
  });
  assert(anon.status === 401, "ganti kata sandi tanpa sesi → 401");
  await anon.arrayBuffer();

  const wrongCurrent = await postJson(
    app,
    "/api/auth/change-password",
    {
      current_password: "bukan-yang-ini",
      new_password: "baru-rahasia-123",
    },
    cookie1,
  );
  assert(wrongCurrent.status === 401, "kata sandi saat ini salah → 401");
  await wrongCurrent.arrayBuffer();

  const tooShort = await postJson(
    app,
    "/api/auth/change-password",
    { current_password: "demo1234", new_password: "pendek" },
    cookie1,
  );
  assert(tooShort.status === 400, "kata sandi baru <8 karakter → 400");
  await tooShort.arrayBuffer();

  const changed = await postJson(
    app,
    "/api/auth/change-password",
    {
      current_password: "demo1234",
      new_password: "baru-rahasia-123",
    },
    cookie1,
  );
  assert(changed.status === 200, "ganti kata sandi benar → 200");
  await changed.arrayBuffer();

  // --- Sesi peminta tetap hidup; sesi lain diputus.
  const me1 = await app.handle(
    new Request("http://localhost/api/auth/me", {
      headers: { cookie: cookie1 },
    }),
  );
  assert(me1.status === 200, "sesi peminta tetap hidup sesudah ganti");
  await me1.arrayBuffer();
  const me2 = await app.handle(
    new Request("http://localhost/api/auth/me", {
      headers: { cookie: cookie2 },
    }),
  );
  assert(me2.status === 401, "sesi lain diputus sesudah ganti kata sandi");
  await me2.arrayBuffer();

  // --- Kata sandi lama tidak lagi bisa login; yang baru bisa.
  const oldLogin = await postJson(app, "/api/auth/login", {
    username: "bidan",
    password: "demo1234",
  });
  assert(oldLogin.status === 401, "login dengan kata sandi lama → 401");
  await oldLogin.arrayBuffer();
  const newLogin = await postJson(app, "/api/auth/login", {
    username: "bidan",
    password: "baru-rahasia-123",
  });
  assert(newLogin.status === 200, "login dengan kata sandi baru → 200");
  await newLogin.arrayBuffer();

  process.stdout.write("SCENARIO-OK\n");
}

await main();
