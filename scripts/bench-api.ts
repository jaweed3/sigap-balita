/**
 * Benchmark read path: login demo lalu ukur semua GET read utama.
 * Dipakai sebelum/sesudah optimasi transport & payload — jalankan server
 * dulu (`bun src/server/index.ts`, default :3000), lalu `bun scripts/bench-api.ts`.
 * Env: BENCH_BASE_URL (default http://127.0.0.1:3000), BENCH_ROUNDS (default 5).
 */
import { gzipSync, brotliCompressSync } from "node:zlib";

const BASE = process.env.BENCH_BASE_URL ?? "http://127.0.0.1:3000";
const ROUNDS = Math.max(1, Number(process.env.BENCH_ROUNDS ?? 5));

async function login(username: string): Promise<string> {
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username, password: "demo1234" }),
  });
  if (!res.ok) throw new Error(`login ${username} gagal: ${res.status}`);
  const cookie = res.headers.get("set-cookie") ?? "";
  const session = cookie.split(";")[0];
  if (!session) throw new Error(`login ${username}: cookie sesi kosong`);
  return session;
}

interface Row {
  path: string;
  status: number;
  rawBytes: number;
  gzipBytes: number;
  brotliBytes: number;
  encoding: string | null;
  etag: boolean;
  msMedian: number;
}

async function benchOne(cookie: string, path: string): Promise<Row> {
  const times: number[] = [];
  let last: Response | null = null;
  for (let i = 0; i < ROUNDS; i++) {
    const t0 = performance.now();
    last = await fetch(`${BASE}${path}`, {
      headers: { cookie, "accept-encoding": "identity" },
    });
    times.push(performance.now() - t0);
    await last.arrayBuffer();
  }
  // Ambil body sekali untuk ukuran raw/gzip/brotli lokal.
  const res = await fetch(`${BASE}${path}`, {
    headers: { cookie, "accept-encoding": "identity" },
  });
  const body = Buffer.from(await res.arrayBuffer());
  times.sort((a, b) => a - b);
  return {
    path,
    status: res.status,
    rawBytes: body.length,
    gzipBytes: gzipSync(body).length,
    brotliBytes: brotliCompressSync(body).length,
    encoding: res.headers.get("content-encoding"),
    etag: Boolean(res.headers.get("etag")),
    msMedian: times[Math.floor(times.length / 2)] ?? 0,
  };
}

async function main(): Promise<void> {
  const bidan = await login("bidan");
  const kader = await login("kader1");
  const rows: Row[] = [];
  for (const p of [
    "/api/summary",
    "/api/evaluation",
    "/api/children?perPage=15",
    "/api/children?perPage=15&status=attention",
    "/api/vaccinations?perPage=10",
    "/api/settings",
    "/api/antigens",
    "/api/agent-trace",
    "/api/audit-trail",
    "/api/messages",
  ]) {
    rows.push(await benchOne(bidan, p));
  }
  // Satu id tugas kader untuk brief (bila ada tugas di seed).
  const tasksRes = await fetch(`${BASE}/api/tasks/mine?scope=latest`, {
    headers: { cookie: kader, "accept-encoding": "identity" },
  });
  const tasksBody = (await tasksRes.json().catch(() => null)) as any;
  const firstTaskId: string | undefined = tasksBody?.tasks?.[0]?.id;
  for (const p of [
    "/api/kader/summary",
    "/api/tasks/mine?scope=latest",
    "/api/kader/children?perPage=10",
    ...(firstTaskId ? [`/api/kader/tasks/${firstTaskId}/brief`] : []),
  ]) {
    rows.push(await benchOne(kader, p));
  }
  console.log(
    `${"endpoint".padEnd(44)} ${"status".padStart(6)} ${"raw".padStart(9)} ${"gzip".padStart(9)} ${"brotli".padStart(9)} ${"median".padStart(9)}  enc/etag`,
  );
  for (const r of rows) {
    console.log(
      `${r.path.padEnd(44)} ${String(r.status).padStart(6)} ${String(r.rawBytes).padStart(9)} ${String(r.gzipBytes).padStart(9)} ${String(r.brotliBytes).padStart(9)} ${`${r.msMedian.toFixed(1)}ms`.padStart(9)}  ${r.encoding ?? "-"}${r.etag ? " etag" : ""}`,
    );
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
