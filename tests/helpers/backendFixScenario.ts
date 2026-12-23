import { randomUUID } from "node:crypto";
import {
  resetAndSeed,
  DEMO_POSYANDU_ID,
} from "../../src/server/services/seedService";
import { createRealPosyanduWithAdmin } from "../../src/server/services/bootstrapAdmin";
import { createApp } from "../../src/server/app";
import { db } from "../../src/server/infrastructure/db";
import { getWorkflowService } from "../../src/server/services/workflowInstance";
import { getBaileysNotifier } from "../../src/server/adapters/baileysWhatsApp";
import { flushQueuedOutbox } from "../../src/server/adapters/baileys/notifier/outbox";
import { createNotifierState } from "../../src/server/adapters/baileys/notifier/context";
import { assert, cookieOf, postJson } from "./scenarioHttp";

/**
 * Skenario regresi backend UNIDA-495 dst (subprocess DB temp,
 * WHATSAPP_PROVIDER=baileys): sesi demo tidak boleh mengendalikan WA
 * asli, kirim demo selalu simulasi, scheduler melewati workspace demo.
 */
async function main(): Promise<void> {
  const realAdminPassword = `uji-${randomUUID()}`;
  await resetAndSeed();
  const { posyanduId: realPosyanduId } = await createRealPosyanduWithAdmin({
    posyanduName: "Posyandu Uji Asli",
    username: "bidan-asli",
    email: "bidan-asli@posyandu.id",
    password: realAdminPassword,
  });
  const app = createApp();

  // --- UNIDA-495: sesi demo vs WhatsApp asli.
  const demoLogin = await postJson(app, "/api/auth/demo-login", {
    username: "bidan",
  });
  assert(demoLogin.status === 200, "demo-login bidan 200");
  const demoCookie = cookieOf(demoLogin);
  await demoLogin.arrayBuffer();

  const waStatus = await app.handle(
    new Request("http://localhost/api/whatsapp/status", {
      headers: { cookie: demoCookie },
    }),
  );
  assert(waStatus.status === 200, "status WA demo 200");
  const waBody = (await waStatus.json()) as {
    provider: string;
    status: string;
    qrDataUrl: string | null;
    phone: string | null;
  };
  assert(
    waBody.provider === "simulated" && waBody.status === "simulated",
    "demo hanya melihat status simulasi, bukan Baileys asli",
  );
  assert(
    waBody.qrDataUrl === null && waBody.phone === null,
    "QR/nomor asli tidak bocor ke demo",
  );

  for (const path of ["/api/whatsapp/connect", "/api/whatsapp/disconnect"]) {
    const res = await postJson(app, path, {}, demoCookie);
    assert(res.status === 403, `${path} dari sesi demo -> 403`);
    await res.arrayBuffer();
  }

  // Kirim manual dari demo (pre-reminder ke nomor yang ditanam demo):
  // walau provider global baileys, hasilnya simulasi, bukan WA nyata.
  db.query(
    `UPDATE children SET mother_phone = '6281200000099' WHERE posyandu_id = ?`,
  ).run(DEMO_POSYANDU_ID);
  const tomorrow = new Date(Date.now() + 24 * 3600 * 1000)
    .toISOString()
    .slice(0, 10);
  const pre = await postJson(
    app,
    "/api/pre-reminders",
    { posyandu_date: tomorrow, offset_days: 1 } as never,
    demoCookie,
  );
  assert(pre.status === 200, "pre-reminder demo 200");
  const preBody = (await pre.json()) as { delivered: number; queued: number };
  assert(preBody.delivered === 0, "pre-reminder demo delivered 0 (simulasi)");
  assert(preBody.queued > 0, "pre-reminder demo tercatat antre simulasi");
  const demoMsgs = db
    .query(
      `SELECT status, channel FROM messages WHERE posyandu_id = ? AND template_code = 'PRE_REMINDER_PARENT'`,
    )
    .all(DEMO_POSYANDU_ID) as { status: string; channel: string }[];
  assert(demoMsgs.length > 0, "pesan demo tercatat");
  assert(
    demoMsgs.every(
      (m) =>
        m.status === "QUEUED_SIMULATED" && m.channel === "SIMULATED_WHATSAPP",
    ),
    "semua pesan demo QUEUED_SIMULATED, tidak ada jalur Baileys",
  );

  // Scheduler: aturan jadwal demo jatuh tempo hari ini pun dilewati.
  const todayDay = Math.min(28, new Date().getUTCDate());
  const cfg = JSON.parse(
    (
      db
        .query(`SELECT scan_config FROM posyandus WHERE id = ?`)
        .get(DEMO_POSYANDU_ID) as { scan_config: string }
    ).scan_config,
  ) as Record<string, unknown>;
  cfg.posyandu_schedule_rule = { kind: "day_of_month", day: todayDay };
  db.query(`UPDATE posyandus SET scan_config = ? WHERE id = ?`).run(
    JSON.stringify(cfg),
    DEMO_POSYANDU_ID,
  );
  const before = (
    db
      .query(`SELECT COUNT(*) AS n FROM messages WHERE posyandu_id = ?`)
      .get(DEMO_POSYANDU_ID) as { n: number }
  ).n;
  await getWorkflowService().sendDuePreReminders();
  const after = (
    db
      .query(`SELECT COUNT(*) AS n FROM messages WHERE posyandu_id = ?`)
      .get(DEMO_POSYANDU_ID) as { n: number }
  ).n;
  assert(
    after === before,
    "scheduler tidak mengirim apa pun untuk workspace demo",
  );

  // Workspace asli tetap bisa memakai jalur Baileys (disconnected -> outbox).
  const realLogin = await postJson(app, "/api/auth/login", {
    username: "bidan-asli",
    password: realAdminPassword,
  });
  assert(realLogin.status === 200, "login bidan asli 200");
  const realCookie = cookieOf(realLogin);
  await realLogin.arrayBuffer();
  const realStatus = await app.handle(
    new Request("http://localhost/api/whatsapp/status", {
      headers: { cookie: realCookie },
    }),
  );
  const realBody = (await realStatus.json()) as { provider: string };
  assert(
    realBody.provider === "baileys",
    "bidan asli melihat provider baileys",
  );

  void realPosyanduId;

  // --- UNIDA-498: kader tidak bisa ubah nomor ibu anak di luar wilayahnya.
  const kaderLogin = await postJson(app, "/api/auth/demo-login", {
    username: "kader1",
  });
  assert(kaderLogin.status === 200, "demo-login kader1 200");
  const kaderCookie = cookieOf(kaderLogin);
  await kaderLogin.arrayBuffer();
  const ownChild = db
    .query(
      `SELECT id FROM children WHERE posyandu_id = ? AND rt_rw = 'RT 01/RW 05' LIMIT 1`,
    )
    .get(DEMO_POSYANDU_ID) as { id: string } | null;
  const otherChild = db
    .query(
      `SELECT c.id FROM children c WHERE c.posyandu_id = ? AND c.rt_rw <> 'RT 01/RW 05'
       AND NOT EXISTS (SELECT 1 FROM visit_tasks t JOIN users u ON u.id = t.assigned_kader_id
         WHERE t.child_id = c.id AND u.username = 'kader1'
           AND t.status IN ('ASSIGNED','IN_PROGRESS','ESCALATED','RESCHEDULED'))
       LIMIT 1`,
    )
    .get(DEMO_POSYANDU_ID) as { id: string } | null;
  assert(
    Boolean(ownChild && otherChild),
    "anak wilayah sendiri & luar tersedia",
  );
  const phoneBefore = (
    db
      .query(`SELECT mother_phone FROM children WHERE id = ?`)
      .get(otherChild!.id) as { mother_phone: string | null }
  ).mother_phone;
  const idor = await postJson(
    app,
    `/api/children/${otherChild!.id}/phone`,
    { phone: "081200001111" },
    kaderCookie,
  );
  assert(idor.status === 403, "kader RT lain ubah nomor ibu -> 403");
  await idor.arrayBuffer();
  const phoneAfter = (
    db
      .query(`SELECT mother_phone FROM children WHERE id = ?`)
      .get(otherChild!.id) as { mother_phone: string | null }
  ).mother_phone;
  assert(
    phoneAfter === phoneBefore,
    "nomor ibu anak luar wilayah tidak berubah",
  );
  const own = await postJson(
    app,
    `/api/children/${ownChild!.id}/phone`,
    { phone: "081200002222" },
    kaderCookie,
  );
  assert(own.status === 200, "kader wilayah sendiri ubah nomor ibu -> 200");
  await own.arrayBuffer();
  const bidanEdit = await postJson(
    app,
    `/api/children/${otherChild!.id}/phone`,
    { phone: "081200003333" },
    demoCookie,
  );
  assert(bidanEdit.status === 200, "bidan ubah nomor ibu anak mana pun -> 200");
  await bidanEdit.arrayBuffer();

  // --- UNIDA-497: outbox antre saat Baileys disconnected, flush saat pulih.
  const bootStatus = await getBaileysNotifier().connectIfCreds();
  assert(
    bootStatus.status === "disconnected" && bootStatus.qrDataUrl === null,
    "auto-connect tanpa creds tidak memunculkan QR",
  );
  // Anak asli dengan nomor ibu untuk pre-reminder workspace asli.
  const realChildId = crypto.randomUUID();
  const nowIsoStr = new Date().toISOString();
  db.query(
    `INSERT INTO children (id, posyandu_id, child_alias, child_name, date_of_birth, sex, mother_name, mother_phone, rt_rw, has_kia_book, status, created_at, updated_at)
     VALUES (?, ?, 'BAL-UJI', 'Anak Uji', '2025-01-01', 'P', 'Ibu Uji', '6281200000777', 'RT 01/RW 05', 1, 'ACTIVE', ?, ?)`,
  ).run(realChildId, realPosyanduId, nowIsoStr, nowIsoStr);
  const realPre = await postJson(
    app,
    "/api/pre-reminders",
    { posyandu_date: tomorrow, offset_days: 1 } as never,
    realCookie,
  );
  assert(realPre.status === 200, "pre-reminder asli 200");
  const realPreBody = (await realPre.json()) as {
    delivered: number;
    queued: number;
  };
  assert(
    realPreBody.delivered === 0 && realPreBody.queued === 1,
    "Baileys disconnected: pesan antre jujur, bukan terkirim",
  );
  const queuedRow = db
    .query(
      `SELECT id, status, recipient_phone FROM messages WHERE posyandu_id = ? AND status = 'QUEUED_NOT_SENT'`,
    )
    .get(realPosyanduId) as {
    id: string;
    status: string;
    recipient_phone: string | null;
  } | null;
  assert(Boolean(queuedRow), "baris QUEUED_NOT_SENT tercatat");
  assert(
    queuedRow!.recipient_phone === "6281200000777",
    "nomor tujuan outbox tersimpan untuk flush",
  );
  const ready = await app.handle(new Request("http://localhost/ready"));
  assert(ready.status === 503, "/ready 503 saat Baileys disconnected");
  const readyBody = (await ready.json()) as {
    ok: boolean;
    whatsapp: { status: string; queued_not_sent: number };
  };
  assert(
    readyBody.ok === false && readyBody.whatsapp.queued_not_sent >= 1,
    "/ready melaporkan antrean apa adanya",
  );
  const health = await app.handle(new Request("http://localhost/health"));
  const healthBody = (await health.json()) as {
    ok: boolean;
    whatsapp: { provider: string; status: string };
  };
  assert(
    health.status === 200 &&
      healthBody.whatsapp.provider === "baileys" &&
      healthBody.whatsapp.status !== "connected",
    "/health liveness 200 tapi status WA jujur",
  );
  // Socket pulih (palsu): flush mengirim antrean dan menandai SENT.
  const sentTo: string[] = [];
  const state = createNotifierState();
  state.status = "connected";
  state.socket = {
    sendMessage: async (jid: string) => {
      sentTo.push(jid);
      return {};
    },
  };
  const flushed = await flushQueuedOutbox({
    state,
    opts: {},
    log: () => {},
  });
  assert(flushed === 1, "flush mengirim 1 pesan antre");
  assert(
    sentTo[0]?.startsWith("6281200000777@"),
    "flush ke nomor ibu yang benar",
  );
  const afterRow = db
    .query(`SELECT status, recipient_phone, sent_at FROM messages WHERE id = ?`)
    .get(queuedRow!.id) as {
    status: string;
    recipient_phone: string | null;
    sent_at: string | null;
  };
  assert(
    afterRow.status === "SENT" && Boolean(afterRow.sent_at),
    "outbox jadi SENT",
  );
  assert(
    afterRow.recipient_phone === null,
    "nomor tujuan dibersihkan sesudah terkirim",
  );
  const flushedAgain = await flushQueuedOutbox({
    state,
    opts: {},
    log: () => {},
  });
  assert(flushedAgain === 0, "flush ulang tidak mengirim ganda");

  // --- UNIDA-511: sesi demo bersama tidak saling menggusur; sid polos
  // ditolak di production.
  const demoCookies: string[] = [];
  for (let i = 0; i < 7; i++) {
    const res = await postJson(app, "/api/auth/demo-login", {
      username: "kader2",
    });
    assert(res.status === 200, `demo-login kader2 ke-${i + 1} 200`);
    demoCookies.push(cookieOf(res));
    await res.arrayBuffer();
  }
  for (const [i, cookie] of demoCookies.entries()) {
    const me = await app.handle(
      new Request("http://localhost/api/auth/me", { headers: { cookie } }),
    );
    assert(
      me.status === 200,
      `sesi demo ke-${i + 1} tetap hidup (cap longgar)`,
    );
    await me.arrayBuffer();
  }
  const token = demoCookies[0].slice(demoCookies[0].indexOf("=") + 1);
  const prevNodeEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  try {
    const plain = await app.handle(
      new Request("http://localhost/api/auth/me", {
        headers: { cookie: `sid=${token}` },
      }),
    );
    assert(plain.status === 401, "cookie sid polos ditolak di production");
    await plain.arrayBuffer();
    const host = await app.handle(
      new Request("http://localhost/api/auth/me", {
        headers: { cookie: `__Host-sid=${token}` },
      }),
    );
    assert(host.status === 200, "cookie __Host-sid diterima di production");
    await host.arrayBuffer();
  } finally {
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNodeEnv;
  }

  // --- UNIDA-509: body limit + kuota endpoint mahal.
  const bigBody = await app.handle(
    new Request("http://localhost/api/agent/ask", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: demoCookie,
        // app.handle tidak menyetel Content-Length sendiri; di server
        // asli header ini datang dari client HTTP.
        "content-length": "1100020",
      },
      body: JSON.stringify({ question: "x".repeat(1_100_000) }),
    }),
  );
  assert(bigBody.status === 413, "body JSON >1MB -> 413");
  await bigBody.arrayBuffer();
  let askStatuses: number[] = [];
  for (let i = 0; i < 31; i++) {
    const res = await postJson(
      app,
      "/api/agent/ask",
      { question: "Berapa jumlah balita?" },
      demoCookie,
    );
    askStatuses.push(res.status);
    await res.arrayBuffer();
  }
  assert(
    askStatuses.slice(0, 30).every((st) => st === 200),
    "30 ask pertama dalam kuota 200",
  );
  assert(askStatuses[30] === 429, "ask ke-31 dalam semenit -> 429");

  // --- UNIDA-510: WAL aktif; impor baris raksasa ditolak tanpa run yatim.
  const journal = db.query(`PRAGMA journal_mode`).get() as {
    journal_mode: string;
  };
  assert(journal.journal_mode === "wal", "SQLite journal_mode WAL");
  const runsBefore = (
    db.query(`SELECT COUNT(*) AS n FROM import_runs`).get() as { n: number }
  ).n;
  const form = new FormData();
  form.set("period", "2026-12");
  form.set(
    "children",
    new File([`child_alias\n${"BAL-001\n".repeat(20_002)}`], "children.csv", {
      type: "text/csv",
    }),
  );
  form.set(
    "measurements",
    new File(["child_alias,period\nBAL-001,2026-12"], "measurements.csv", {
      type: "text/csv",
    }),
  );
  form.set(
    "immunizations",
    new File(["child_alias,antigen\nBAL-001,BCG"], "immunizations.csv", {
      type: "text/csv",
    }),
  );
  const bigImport = await app.handle(
    new Request("http://localhost/api/imports", {
      method: "POST",
      headers: { cookie: demoCookie },
      body: form,
    }),
  );
  assert(bigImport.status === 400, "impor >20rb baris -> 400");
  await bigImport.arrayBuffer();
  const runsAfter = (
    db.query(`SELECT COUNT(*) AS n FROM import_runs`).get() as { n: number }
  ).n;
  assert(
    runsAfter === runsBefore,
    "tidak ada import_run yatim dari file raksasa",
  );

  // --- UNIDA-513: daftar tugas kader tanpa field sensitif.
  const mine = await app.handle(
    new Request("http://localhost/api/tasks/mine", {
      headers: { cookie: kaderCookie },
    }),
  );
  assert(mine.status === 200, "tasks/mine kader 200");
  const mineBody = (await mine.json()) as { tasks: Record<string, unknown>[] };
  assert(
    mineBody.tasks.every(
      (t) =>
        !("mother_phone" in t) &&
        !("health_history" in t) &&
        !("allergies" in t) &&
        !("blood_type" in t),
    ),
    "daftar tugas tidak membawa mother_phone/field kesehatan",
  );

  // --- UNIDA-515: envelope error seragam, auth sebelum validasi.
  const unauth = await app.handle(
    new Request("http://localhost/api/agent/ask", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ question: 12345 }),
    }),
  );
  assert(
    unauth.status === 401,
    "anonim + body invalid -> 401, bukan 422 bocor",
  );
  const unauthBody = (await unauth.json()) as { error: string; code: string };
  assert(unauthBody.code === "UNAUTHORIZED", "envelope 401 ber-code");
  assert(
    unauth.headers.get("x-frame-options") === "DENY",
    "401 onRequest ber-security-header",
  );
  const invalid = await postJson(app, "/api/auth/login", {
    username: 12345,
  } as never);
  assert(invalid.status === 422, "validasi login -> 422");
  const invalidText = await invalid.text();
  assert(!invalidText.includes("12345"), "validasi tidak merefleksikan input");
  const invalidBody = JSON.parse(invalidText) as {
    error: string;
    code: string;
    fields: { field: string; message: string }[];
  };
  assert(invalidBody.code === "VALIDATION_ERROR", "envelope validasi ber-code");
  assert(
    invalidBody.fields.some((f) => f.field === "username"),
    "fields per-field Indonesia tersedia",
  );
  const parse = await app.handle(
    new Request("http://localhost/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{rusak",
    }),
  );
  assert(parse.status === 400, "JSON rusak -> 400");
  const parseBody = (await parse.json()) as { code: string };
  assert(parseBody.code === "PARSE_ERROR", "envelope parse ber-code");
  const options = await app.handle(
    new Request("http://localhost/api/summary", { method: "OPTIONS" }),
  );
  assert(options.status === 204, "OPTIONS -> 204, bukan NOT_FOUND polos");
  assert(
    options.headers.get("x-content-type-options") === "nosniff",
    "OPTIONS ber-security-header",
  );
  await options.arrayBuffer();
  const notFound = await app.handle(
    new Request("http://localhost/api/tidak-ada", {
      headers: { cookie: demoCookie },
    }),
  );
  assert(notFound.status === 404, "route API tak dikenal -> 404");
  const nfBody = (await notFound.json()) as { error: string; code: string };
  assert(
    nfBody.code === "NOT_FOUND" && Boolean(nfBody.error),
    "envelope 404 seragam",
  );

  // --- UNIDA-521: agentAsk kader melihat seluruh wilayah (>50 anak).
  const now521 = new Date().toISOString();
  for (let i = 1; i <= 55; i++) {
    const id = crypto.randomUUID();
    db.query(
      `INSERT INTO children (id, posyandu_id, child_alias, child_name, date_of_birth, sex, mother_name, rt_rw, has_kia_book, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, '2025-01-01', 'P', 'Ibu Urut', 'RT 01/RW 05', 1, 'ACTIVE', ?, ?)`,
    ).run(
      id,
      DEMO_POSYANDU_ID,
      `BAL-U${String(i).padStart(2, "0")}`,
      `AnakUrut${i}`,
      now521,
      now521,
    );
    if (i === 55) {
      db.query(
        `INSERT INTO measurements (id, posyandu_id, child_id, measured_date, period_label, weight_kg, height_cm, source, created_at)
         VALUES (?, ?, ?, '2026-12-01', '2026-12', 9.9, 80, 'IMPORT', ?)`,
      ).run(crypto.randomUUID(), DEMO_POSYANDU_ID, id, now521);
    }
  }
  const ask55 = await postJson(
    app,
    "/api/agent/ask",
    { question: "Berat AnakUrut55 berapa?" },
    kaderCookie,
  );
  assert(ask55.status === 200, "agent ask kader anak ke-55 200");
  const ask55Body = (await ask55.json()) as {
    title?: string;
    lines?: string[];
  };
  assert(
    ask55Body.title === "AnakUrut55" &&
      Boolean(ask55Body.lines?.join(" ").includes("9.9")),
    "anak di luar 50 pertama tetap ketemu di agentAsk kader",
  );

  // --- UNIDA-506: preview penerima pre-reminder exact.
  const insertChild506 = (
    alias: string,
    dob: string,
    phone: string | null,
    status = "ACTIVE",
  ) => {
    db.query(
      `INSERT INTO children (id, posyandu_id, child_alias, child_name, date_of_birth, sex, mother_name, mother_phone, rt_rw, has_kia_book, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'P', 'Ibu Preview', ?, 'RT 01/RW 05', 1, ?, ?, ?)`,
    ).run(
      crypto.randomUUID(),
      realPosyanduId,
      alias,
      `Anak ${alias}`,
      dob,
      phone,
      status,
      now521,
      now521,
    );
  };
  insertChild506("BAL-P1", "2025-01-01", null);
  insertChild506("BAL-P2", "2025-01-01", "bukan-nomor");
  insertChild506("BAL-P3", "2019-01-01", "6281200000888");
  insertChild506("BAL-P4", "2025-01-01", "6281200000999", "MOVED");
  const preview = await postJson(
    app,
    "/api/pre-reminders/preview",
    { posyandu_date: tomorrow, offset_days: 0 } as never,
    realCookie,
  );
  assert(preview.status === 200, "preview pre-reminder 200");
  const previewBody = (await preview.json()) as {
    eligible: number;
    recipients: number;
    skipped_no_phone: number;
    already_sent: number;
    provider: string;
    example_message: string | null;
  };
  assert(previewBody.eligible === 3, "preview eligible exact (aktif <5th)");
  assert(
    previewBody.recipients === 1,
    "preview recipients exact (nomor valid)",
  );
  assert(
    previewBody.skipped_no_phone === 2,
    "preview skipped tanpa nomor valid",
  );
  assert(
    previewBody.already_sent === 0,
    "preview already_sent 0 sebelum kirim",
  );
  assert(
    Boolean(previewBody.example_message?.includes("Ibu Uji")),
    "preview contoh pesan ter-render",
  );
  const send506 = await postJson(
    app,
    "/api/pre-reminders",
    { posyandu_date: tomorrow, offset_days: 0 } as never,
    realCookie,
  );
  assert(send506.status === 200, "kirim pre-reminder sesudah preview 200");
  await send506.arrayBuffer();
  const preview2 = await postJson(
    app,
    "/api/pre-reminders/preview",
    { posyandu_date: tomorrow, offset_days: 0 } as never,
    realCookie,
  );
  const preview2Body = (await preview2.json()) as {
    recipients: number;
    already_sent: number;
  };
  assert(
    preview2Body.recipients === 0 && preview2Body.already_sent === 1,
    "preview sesudah kirim: recipients 0, already_sent 1",
  );
  const demoPreview = await postJson(
    app,
    "/api/pre-reminders/preview",
    { posyandu_date: tomorrow, offset_days: 0 } as never,
    demoCookie,
  );
  const demoPreviewBody = (await demoPreview.json()) as { provider: string };
  assert(
    demoPreviewBody.provider === "simulated",
    "preview demo melaporkan provider simulasi",
  );
  const kaderPreview = await postJson(
    app,
    "/api/pre-reminders/preview",
    { posyandu_date: tomorrow, offset_days: 0 } as never,
    kaderCookie,
  );
  assert(kaderPreview.status === 403, "preview khusus bidan -> kader 403");
  await kaderPreview.arrayBuffer();

  // --- UNIDA-518: berat terstruktur outcome kader.
  const kaderTask = db
    .query(
      `SELECT t.id FROM visit_tasks t JOIN users u ON u.id = t.assigned_kader_id
       WHERE u.username = 'kader1' AND t.posyandu_id = ? LIMIT 1`,
    )
    .get(DEMO_POSYANDU_ID) as { id: string } | null;
  assert(Boolean(kaderTask), "tugas kader1 tersedia untuk outcome");
  db.query(`UPDATE visit_tasks SET status = 'ASSIGNED' WHERE id = ?`).run(
    kaderTask!.id,
  );
  const badWeight = await postJson(
    app,
    `/api/tasks/${kaderTask!.id}/outcome`,
    {
      outcome_code: "VISITED_BRING_CHILD",
      weight_kg: 40,
      client_mutation_id: "mut-weight-bad",
    } as never,
    kaderCookie,
  );
  assert(badWeight.status === 400, "weight_kg 40 -> 400");
  await badWeight.arrayBuffer();
  const goodWeight = await postJson(
    app,
    `/api/tasks/${kaderTask!.id}/outcome`,
    {
      outcome_code: "VISITED_BRING_CHILD",
      weight_kg: 9.456,
      client_mutation_id: "mut-weight-good",
    } as never,
    kaderCookie,
  );
  assert(goodWeight.status === 200, "outcome dengan weight_kg valid -> 200");
  await goodWeight.arrayBuffer();
  const storedWeight = db
    .query(
      `SELECT weight_kg FROM visit_outcomes WHERE client_mutation_id = 'mut-weight-good'`,
    )
    .get() as { weight_kg: number } | null;
  assert(
    storedWeight?.weight_kg === 9.46,
    "weight_kg tersimpan terbulatkan 2 desimal",
  );
  const brief518 = await app.handle(
    new Request(`http://localhost/api/kader/tasks/${kaderTask!.id}/brief`, {
      headers: { cookie: kaderCookie },
    }),
  );
  assert(brief518.status === 200, "brief tugas kader 200");
  const brief518Body = (await brief518.json()) as {
    outcomes: { weight_kg: number | null }[];
  };
  assert(
    brief518Body.outcomes.some((o) => o.weight_kg === 9.46),
    "weight_kg terbaca kembali di brief outcome",
  );

  console.log("SCENARIO-OK");
}

await main();
