import { join } from "node:path";
import { resetAndSeed } from "../../src/server/services/seedService";
import { createApp } from "../../src/server/app";

/**
 * Skenario endpoint riwayat impor (subprocess DB temp, pola authScenario):
 * bidan melihat daftar impor terbaru dulu (seed + satu unggahan baru),
 * tanpa sesi ditolak 401, kader ditolak 403.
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

  const login = await postJson(app, "/api/auth/login", {
    username: "bidan",
    password: "demo1234",
  });
  assert(login.status === 200, `login bidan → 200 (dapat ${login.status})`);
  const bidanCookie = cookieOf(login);
  await login.arrayBuffer();

  const noAuth = await app.handle(new Request("http://localhost/api/imports"));
  assert(noAuth.status === 401, `tanpa sesi → 401 (dapat ${noAuth.status})`);
  await noAuth.arrayBuffer();

  const kaderLogin = await postJson(app, "/api/auth/login", {
    username: "kader1",
    password: "demo1234",
  });
  assert(kaderLogin.status === 200, "login kader1 → 200");
  const kaderRes = await app.handle(
    new Request("http://localhost/api/imports", {
      headers: { cookie: cookieOf(kaderLogin) },
    }),
  );
  assert(kaderRes.status === 403, `kader → 403 (dapat ${kaderRes.status})`);
  await kaderRes.arrayBuffer();

  // Unggahan kedua (tiga file contoh) → run baru di urutan pertama.
  const sampleDir = join(import.meta.dir, "..", "..", "sample-data");
  const form = new FormData();
  form.set("period", "2026-12");
  form.set("children", Bun.file(join(sampleDir, "children.csv")));
  form.set("measurements", Bun.file(join(sampleDir, "measurements.csv")));
  form.set("immunizations", Bun.file(join(sampleDir, "immunizations.csv")));
  const upload = await app.handle(
    new Request("http://localhost/api/imports", {
      method: "POST",
      headers: { cookie: bidanCookie },
      body: form,
    }),
  );
  assert(upload.status === 200, `unggah kedua → 200 (dapat ${upload.status})`);
  await upload.arrayBuffer();

  const listRes = await app.handle(
    new Request("http://localhost/api/imports", {
      headers: { cookie: bidanCookie },
    }),
  );
  assert(
    listRes.status === 200,
    `daftar riwayat → 200 (dapat ${listRes.status})`,
  );
  const body = (await listRes.json()) as {
    imports: Array<{
      importRun: {
        period_label: string;
        status: string;
        files: Array<{ file: string; accepted: number; rejected: number }>;
      };
    }>;
  };
  assert(Array.isArray(body.imports), "respons membawa array imports");
  assert(body.imports.length >= 2, "riwayat berisi seed + unggahan baru");
  assert(
    body.imports[0].importRun.period_label === "2026-12",
    "terbaru dulu: periode 2026-12 di urutan pertama",
  );
  const files = body.imports[0].importRun.files.map((f) => f.file);
  assert(
    files.includes("children.csv") &&
      files.includes("measurements.csv") &&
      files.includes("immunizations.csv"),
    "run terbaru membawa hitungan per file tidy",
  );

  console.log("SCENARIO-OK");
}

await main();
