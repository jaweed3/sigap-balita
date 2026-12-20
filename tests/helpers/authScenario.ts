import { resetAndSeed } from "../../src/server/services/seedService";
import { createRealPosyanduWithAdmin } from "../../src/server/services/bootstrapAdmin";
import { insertUser } from "../../src/server/repositories/users";
import { db, nowIso, uuid } from "../../src/server/infrastructure/db";
import { createApp } from "../../src/server/app";

/**
 * Skenario integrasi auth (subprocess DB temp, pola readPathScenario):
 * lockout login setelah 5 kegagalan, lalu ganti kata sandi — sesi peminta
 * di-rotate (token lama mati, cookie baru hidup), sesi lain diputus,
 * login lama ditolak, login baru diterima. Ditambah pemisahan demo↔asli:
 * akun demo ditolak di login production, demo-login khusus bekerja,
 * reset demo dari sesi asli ditolak dan tidak menyentuh data asli.
 */
import { assert, cookieOf, postJson } from "./scenarioHttp";
async function main(): Promise<void> {
  await resetAndSeed();
  // Workspace asli: bidan bootstrap + kader2 asli (sandi uji "demo1234"
  // hanya di non-production — skenario ini memang non-production).
  const { posyanduId: realPosyanduId } = await createRealPosyanduWithAdmin({
    posyanduName: "Posyandu Uji Asli",
    username: "bidan",
    email: "bidan@posyandu.id",
    password: "demo1234",
  });
  const now = nowIso();
  insertUser({
    id: uuid(),
    posyandu_id: realPosyanduId,
    role: "KADER",
    display_name: "Kader Uji",
    username: "kader2",
    email: "kader2@posyandu.id",
    password_hash: await Bun.password.hash("demo1234"),
    phone_pseudonym: null,
    created_at: now,
    updated_at: now,
  });
  const app = createApp();

  // --- Pemisahan demo↔asli: akun demo (kader1, khusus demo) ditolak di
  // login production walau sandinya benar; pintu demo-login menerima.
  const demoViaReal = await postJson(app, "/api/auth/login", {
    username: "kader1",
    password: "demo1234",
  });
  assert(demoViaReal.status === 401, "akun demo ditolak di login production");
  await demoViaReal.arrayBuffer();

  const demoLogin = await postJson(app, "/api/auth/demo-login", {
    username: "bidan",
  });
  assert(demoLogin.status === 200, "demo-login bidan → 200");
  const demoBody = (await demoLogin.json()) as {
    user: { is_demo: boolean; username: string };
  };
  assert(demoBody.user.is_demo === true, "sesi demo bertanda is_demo");
  const demoCookie = cookieOf(demoLogin);
  const demoSummary = await app.handle(
    new Request("http://localhost/api/summary", {
      headers: { cookie: demoCookie },
    }),
  );
  assert(demoSummary.status === 200, "sesi demo bisa membaca workspace demo");
  await demoSummary.arrayBuffer();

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
  const rotatedCookie = cookieOf(changed);
  assert(
    rotatedCookie.length > 0,
    "respons ganti sandi menerbitkan cookie baru",
  );
  assert(
    rotatedCookie !== cookie1,
    "token hasil rotasi berbeda dari token lama",
  );
  await changed.arrayBuffer();

  // --- Sesi peminta diteruskan lewat token BARU; token lama dicabut; sesi lain diputus.
  const me1 = await app.handle(
    new Request("http://localhost/api/auth/me", {
      headers: { cookie: rotatedCookie },
    }),
  );
  assert(
    me1.status === 200,
    "sesi peminta hidup lewat token baru sesudah rotasi",
  );
  await me1.arrayBuffer();
  const meOld = await app.handle(
    new Request("http://localhost/api/auth/me", {
      headers: { cookie: cookie1 },
    }),
  );
  assert(meOld.status === 401, "token lama dicabut sesudah rotasi ganti sandi");
  await meOld.arrayBuffer();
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

  // --- Throttle ganti sandi: 5x sandi-saat-ini salah → kunci; ke-6 (benar) 429.
  for (let i = 1; i <= 5; i++) {
    const wrongPw = await postJson(
      app,
      "/api/auth/change-password",
      {
        current_password: `salah-lagi-${i}`,
        new_password: "baru-lagi-123",
      },
      rotatedCookie,
    );
    assert(wrongPw.status === 401, `ganti sandi salah ke-${i} → 401`);
    await wrongPw.arrayBuffer();
  }
  const pwLocked = await postJson(
    app,
    "/api/auth/change-password",
    {
      current_password: "baru-rahasia-123",
      new_password: "baru-lagi-123",
    },
    rotatedCookie,
  );
  assert(pwLocked.status === 429, "ganti sandi ke-6 sesudah 5 salah → 429");
  await pwLocked.arrayBuffer();

  // --- Login production pakai EMAIL (case-insensitive) juga diterima.
  const emailLogin = await postJson(app, "/api/auth/login", {
    username: "BIDAN@Posyandu.ID",
    password: "baru-rahasia-123",
  });
  assert(emailLogin.status === 200, "login pakai email (huruf campur) → 200");
  const emailCookie = cookieOf(emailLogin);
  await emailLogin.arrayBuffer();

  // --- Isolasi reset: bidan asli tidak bisa reset demo; bidan demo bisa,
  // dan data asli tetap utuh sesudahnya.
  const resetByReal = await app.handle(
    new Request("http://localhost/api/demo/reset", {
      method: "POST",
      headers: { cookie: emailCookie },
    }),
  );
  assert(resetByReal.status === 403, "reset demo dari sesi asli → 403");
  await resetByReal.arrayBuffer();

  const demoLogin2 = await postJson(app, "/api/auth/demo-login", {
    username: "bidan",
  });
  assert(demoLogin2.status === 200, "demo-login ulang → 200");
  const demoCookie2 = cookieOf(demoLogin2);
  await demoLogin2.arrayBuffer();
  const resetByDemo = await app.handle(
    new Request("http://localhost/api/demo/reset", {
      method: "POST",
      headers: { cookie: demoCookie2 },
    }),
  );
  assert(resetByDemo.status === 200, "reset dari sesi demo → 200");
  await resetByDemo.arrayBuffer();

  // Sesi yang memicu reset tidak boleh ikut terhapus: kalau terhapus, UI
  // menampilkan angka lama sampai pengguna memuat ulang halaman.
  const afterReset = await app.handle(
    new Request("http://localhost/api/summary", {
      headers: { cookie: demoCookie2 },
    }),
  );
  assert(
    afterReset.status === 200,
    "sesi demo pemanggil reset tetap hidup → 200",
  );
  await afterReset.arrayBuffer();

  const realAfterReset = await postJson(app, "/api/auth/login", {
    username: "bidan@posyandu.id",
    password: "baru-rahasia-123",
  });
  assert(realAfterReset.status === 200, "akun asli utuh sesudah reset demo");
  await realAfterReset.arrayBuffer();

  const demoAccounts = await app.handle(
    new Request("http://localhost/api/auth/demo-accounts"),
  );
  assert(demoAccounts.status === 200, "daftar akun demo publik → 200");
  const accountsBody = (await demoAccounts.json()) as {
    accounts: Array<{ username: string; role: string; rt_rw: string | null }>;
  };
  assert(
    accountsBody.accounts.length === 3 &&
      accountsBody.accounts[0]?.role === "BIDAN" &&
      accountsBody.accounts.some((a) => a.rt_rw === "RT 01/RW 05") &&
      accountsBody.accounts.some((a) => a.rt_rw === "RT 02/RW 05"),
    "tiga akun demo terdaftar untuk pemilih peran",
  );

  // --- Audit auth tercatat (sukses/gagal/terkunci/ganti sandi/logout).
  const logoutRes = await postJson(app, "/api/auth/logout", {}, rotatedCookie);
  assert(logoutRes.status === 200, "logout → 200");
  await logoutRes.arrayBuffer();
  const actions = (
    db.query(`SELECT action FROM audit_logs`).all() as { action: string }[]
  ).map((r) => r.action);
  for (const expected of [
    "LOGIN_SUCCESS",
    "LOGIN_FAILED",
    "LOGIN_LOCKED",
    "PASSWORD_CHANGED",
    "PASSWORD_CHANGE_FAILED",
    "LOGOUT",
  ]) {
    assert(actions.includes(expected), `audit memuat ${expected}`);
  }

  process.stdout.write("SCENARIO-OK\n");
}

await main();
