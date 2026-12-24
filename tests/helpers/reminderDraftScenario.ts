/**
 * Skenario integrasi UNIDA-530 (subprocess DB temp): tool draft_reminder_message
 * lewat LlmAgentOrchestrator + fallback deterministik, review bidan lewat HTTP
 * (edit, tolak, setujui), scope posyandu, outbox simulasi, dan audit trail.
 * Mencetak SCENARIO-OK bila semua asersi lolos.
 */
import { createHash } from "node:crypto";
import {
  SEED_POSYANDU_ID,
  resetAndSeed,
} from "@server/modules/demo/service/seedService";
import { importBundle } from "@server/modules/imports/service/importService";
import { DeterministicAgentOrchestrator } from "@server/modules/agent/service/agentService";
import { LlmAgentOrchestrator } from "@server/modules/agent/service/llmAgentService";
import { createApp } from "@server/app";
import { db, nowIso, uuid } from "@server/infrastructure/db";
import { getAgentTrace } from "@server/modules/summary/service/summaryService";
import { listRecentAudit } from "@server/modules/shared/repository/audit";
import { toAuditTrail } from "@server/modules/summary/service/summary/shared";
import {
  createRerunImportRun,
  getImportRun,
} from "@server/modules/imports/repository/imports";
import { listTasksForCycle } from "@server/modules/cycles/repository/cycles";
import { listToolCalls } from "@server/modules/cycles/repository/cycles/agentRuns";
import { listMessages } from "@server/modules/messages/repository/messages";
import { listChildren } from "@server/modules/children/repository/children";
import {
  findUserByRole,
  findUserById,
  type UserRow,
} from "@server/modules/users/repository/users";
import { getWorkflowService } from "@server/modules/shared/service/workflowInstance";
import { getReminderDraft } from "@server/modules/shared/service/workflow/reminderDraft";
import { sessionCookie } from "@server/infrastructure/session";
import { assert, cookieOf, postJson } from "./scenarioHttp";

function assertHttp(cond: boolean, label: string, res: Response): void {
  assert(cond, `${label} (HTTP ${res.status})`);
}

const PERIOD = "2026-12";
const CHILDREN_HEADER =
  "child_alias,child_name_synthetic,date_of_birth,sex,mother_name_synthetic,mother_phone,rt_rw,dasawisma,has_kia_book,birth_weight_kg,posyandu_status";
const MEAS_HEADER =
  "child_alias,period,measured_date,weight_kg,height_cm,source,status_marker_from_source";
const IMM_HEADER = "child_alias,antigen,dose_status,date_given,due_date,place";

const aliases = ["BAL-9301", "BAL-9302", "BAL-9303", "BAL-9304"];
const childRow = (alias: string) =>
  `${alias},Nama Anak ${alias},2024-03-10,L,Ibu Nama ${alias},628111000930,RT 01/RW 05,Melati 1,YA,3.10,ACTIVE`;
const measRow = (alias: string, period: string, kg: string) =>
  `${alias},${period},${period}-15,${kg},82.5,POSYANDU,NORMAL`;

const toolResp = (calls: [string, Record<string, unknown>][]) => ({
  choices: [
    {
      finish_reason: "tool_calls",
      message: {
        role: "assistant",
        content: "",
        tool_calls: calls.map(([name, args], i) => ({
          id: `call-${i}`,
          type: "function",
          function: { name, arguments: JSON.stringify(args) },
        })),
      },
    },
  ],
});
const textResp = (content: string) => ({
  choices: [{ finish_reason: "stop", message: { role: "assistant", content } }],
});

async function req(
  app: ReturnType<typeof createApp>,
  method: "GET" | "PUT" | "POST",
  path: string,
  cookie: string,
  body?: Record<string, unknown>,
): Promise<Response> {
  return app.handle(
    new Request(`http://localhost${path}`, {
      method,
      headers: {
        "content-type": "application/json",
        cookie,
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    }),
  );
}

async function jsonBody(res: Response): Promise<any> {
  return res.json();
}

async function main(): Promise<void> {
  await resetAndSeed();
  const bidan = findUserByRole(SEED_POSYANDU_ID, "BIDAN");
  assert(!!bidan, "bidan seed ditemukan");
  const posyanduId = bidan!.posyandu_id;

  const imported = await importBundle({
    posyanduId,
    uploadedBy: bidan!.id,
    period: PERIOD,
    files: {
      childrenCsv: [CHILDREN_HEADER, ...aliases.map(childRow)].join("\n"),
      // Tidak ditimbang pada bulan berjalan → semua terflag ABSENT_CURRENT.
      measurementsCsv: [
        MEAS_HEADER,
        ...aliases.flatMap((a) => [
          measRow(a, "2026-10", "9.10"),
          measRow(a, "2026-11", "9.30"),
        ]),
      ].join("\n"),
      immunizationsCsv: [
        IMM_HEADER,
        ...aliases.map((a) => `${a},BCG,DUE,,2026-10-01,POSYANDU`),
      ].join("\n"),
    },
  });
  assert(imported.inserted, "impor awal masuk");
  const children = listChildren(posyanduId);
  const childByAlias = new Map(children.map((c) => [c.child_alias, c]));
  assert(
    aliases.every((a) => childByAlias.has(a)),
    "4 anak uji terdaftar",
  );

  const input = (importRunId: string) => ({
    posyanduId,
    importRunId,
    period: PERIOD,
    triggeredByUserId: bidan!.id,
  });

  // ── Fallback deterministik: draf tetap tersedia + jejak terlihat ──────
  const fallback = await new DeterministicAgentOrchestrator().runScan(
    input(imported.importRunId),
  );
  const allFallbackTasks = listTasksForCycle(fallback.cycleId);
  const fallbackTasks = aliases.map((a) =>
    allFallbackTasks.find((t) => t.child_alias === a),
  );
  assert(
    fallbackTasks.every((t) => t?.status === "PENDING_MIDWIFE_APPROVAL"),
    "fallback membuat 4 tugas pending untuk anak uji",
  );
  for (const t of fallbackTasks) {
    assert(
      t.reminder_draft &&
        t.reminder_draft_status === "PENDING_MIDWIFE_APPROVAL" &&
        t.reminder_draft_source === "DETERMINISTIC_FALLBACK" &&
        t.reminder_follow_up_reason === "TINDAK_LANJUT_UMUM",
      "draf fallback terikat ke tugas dengan status menunggu",
    );
    assert(
      !t.reminder_draft.includes(t.child_name) &&
        !t.reminder_draft.includes(t.mother_name) &&
        !t.reminder_draft.includes(t.child_alias) &&
        !t.reminder_draft.includes("628111") &&
        !t.reminder_draft.includes("—"),
      "teks draf fallback bebas PII dan long dash",
    );
  }
  const fallbackToolCalls = listToolCalls(fallback.agentRunId);
  const fallbackDraftStep = fallbackToolCalls.find(
    (s) => s.tool_name === "draft_reminder_message",
  );
  assert(!!fallbackDraftStep, "jejak fallback mencatat draft_reminder_message");
  assert(
    JSON.parse(fallbackDraftStep.output_summary).drafts > 0,
    "ringkasan jejak fallback mencatat jumlah draf",
  );
  assert(listMessages(posyanduId).length === 0, "belum ada pesan outbox");

  // ── Mode LLM: tool dipanggil, alias karangan ditolak, draf diikat ─────
  const sourceRun = getImportRun(imported.importRunId, posyanduId);
  const rerunImportId = createRerunImportRun({
    id: uuid(),
    posyanduId,
    uploadedBy: bidan!.id,
    period: PERIOD,
    source: sourceRun!,
    now: new Date().toISOString(),
  });
  const chatBodies: any[] = [];
  let turn = 0;
  const fetchFn = async (_url: unknown, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body));
    chatBodies.push(body);
    turn++;
    let response: unknown;
    if (turn === 1) {
      response = toolResp([["get_register_overview", { period: PERIOD }]]);
    } else if (turn === 2) {
      response = toolResp([
        ["compute_skdn", { period: PERIOD }],
        ["scan_missing_services", { period: PERIOD }],
      ]);
    } else if (turn === 3) {
      response = toolResp([
        [
          "draft_reminder_message",
          {
            period: PERIOD,
            child_alias: "BAL-9301",
            follow_up_reason: "TIDAK_DITIMBANG",
          },
        ],
        [
          "draft_reminder_message",
          {
            period: PERIOD,
            child_alias: "BAL-KARANGAN",
            follow_up_reason: "IMUNISASI",
          },
        ],
      ]);
    } else {
      response = textResp(
        "Ringkasan untuk bidan: draf pengingat menunggu persetujuan bidan.",
      );
    }
    return new Response(JSON.stringify(response), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  };
  const llm = await new LlmAgentOrchestrator({
    apiKey: "test-key",
    baseUrl: "https://example.invalid/v1",
    model: "fake-model",
    fetchFn: fetchFn as typeof fetch,
    maxIterations: 6,
  }).runScan(input(rerunImportId));

  assert(
    chatBodies[0].tools.some(
      (t: any) => t.function.name === "draft_reminder_message",
    ),
    "tool terdaftar di payload LLM",
  );
  const draftMessages = chatBodies[3].messages.filter(
    (m: any) =>
      m.role === "tool" &&
      (m.content.includes("draft_body") ||
        m.content.includes("DRAFT_REJECTED")),
  );
  assert(draftMessages.length === 2, "dua hasil tool dikembalikan ke model");
  const accepted = JSON.parse(draftMessages[0].content);
  const rejected = JSON.parse(draftMessages[1].content);
  assert(
    accepted.status === "PENDING_MIDWIFE_APPROVAL" &&
      accepted.child_alias === "BAL-9301" &&
      accepted.follow_up_reason_label === "Penimbangan belum tercatat",
    "draf valid berstatus menunggu persetujuan",
  );
  assert(
    !accepted.draft_body.includes("Nama Anak") &&
      !accepted.draft_body.includes("Ibu Nama") &&
      !accepted.draft_body.includes("628111") &&
      !accepted.draft_body.includes("BAL-") &&
      !accepted.draft_body.includes("—") &&
      !accepted.draft_body.includes("BCG"),
    "teks draf tak memuat PII, alias, diagnosis, atau alasan di luar jenisnya",
  );
  assert(
    accepted.draft_body.includes("Penimbangan pada bulan ini belum tercatat"),
    "teks draf mengikuti jenis alasan kanonis",
  );
  assert(
    rejected.status === "DRAFT_REJECTED" &&
      rejected.rejection.code === "UNKNOWN_ALIAS",
    "alias karangan ditolak",
  );
  assert(
    !JSON.stringify(rejected).includes("BAL-KARANGAN"),
    "alias karangan tidak dipantulkan",
  );

  const llmSteps = listToolCalls(llm.agentRunId);
  assert(
    llmSteps.some(
      (s) =>
        s.tool_name === "draft_reminder_message" &&
        JSON.parse(s.output_summary).status === "PENDING_MIDWIFE_APPROVAL",
    ),
    "draf terlihat di jejak agent",
  );
  assert(
    llmSteps.some(
      (s) =>
        s.tool_name === "draft_reminder_message" &&
        JSON.parse(s.output_summary).code === "UNKNOWN_ALIAS",
    ),
    "penolakan alias tercatat di jejak",
  );
  const trace = getAgentTrace(bidan!);
  const draftTrace = trace.toolCalls.find(
    (tc: any) => tc.step?.title === "Draf pengingat disusun",
  );
  assert(!!draftTrace, "jejak punya label bahasa bidan untuk draf");
  assert(
    !draftTrace.step.description.includes("—"),
    "tidak ada long dash di jejak",
  );
  assert(
    listMessages(posyanduId).length === 0,
    "mode LLM juga belum mengirim pesan",
  );

  const allTasks = listTasksForCycle(llm.cycleId);
  const tasks = aliases.map((a) => allTasks.find((t) => t.child_alias === a));
  assert(
    tasks.every((t) => t?.status === "PENDING_MIDWIFE_APPROVAL"),
    "4 tugas uji pada siklus LLM menunggu persetujuan",
  );
  const taskOf = (alias: string) => {
    const t = tasks.find((x) => x.child_alias === alias);
    assert(!!t, `tugas ${alias} ditemukan`);
    return t!;
  };
  const taskA = taskOf("BAL-9301");
  const taskB = taskOf("BAL-9302");
  const taskC = taskOf("BAL-9303");
  const taskD = taskOf("BAL-9304");
  assert(
    taskA.reminder_draft === accepted.draft_body &&
      taskA.reminder_draft_source === "LLM_TOOL" &&
      taskA.reminder_follow_up_reason === "TIDAK_DITIMBANG",
    "draf tool LLM diikat ke tugas yang bersangkutan",
  );
  assert(
    [taskB, taskC, taskD].every(
      (t) => t.reminder_draft_source === "DETERMINISTIC_FALLBACK",
    ),
    "tugas lain tetap mendapat draf fallback kanonis",
  );

  // ── HTTP bidan: login demo + scope ────────────────────────────────────
  const app = createApp();
  const login = await postJson(app, "/api/auth/demo-login", {
    username: "bidan",
  });
  assertHttp(login.status === 200, "login demo bidan", login);
  const cookie = cookieOf(login);

  // Posyandu lain (asli) + bidan lain untuk uji scope.
  const otherPosyanduId = uuid();
  const otherBidanId = uuid();
  const now = nowIso();
  db.query(
    `INSERT INTO posyandus (id, kind, name, created_at, updated_at) VALUES (?, 'real', 'Posyandu Lain', ?, ?)`,
  ).run(otherPosyanduId, now, now);
  db.query(
    `INSERT INTO users (id, posyandu_id, role, display_name, username, password_hash, created_at, updated_at)
     VALUES (?, ?, 'BIDAN', 'Bidan Lain', 'bidan_lain', ?, ?, ?)`,
  ).run(
    otherBidanId,
    otherPosyanduId,
    await Bun.password.hash("sandi-uji"),
    now,
    now,
  );
  const otherToken = crypto.randomUUID();
  db.query(
    `INSERT INTO sessions (token_hash, user_id, created_at, last_seen_at, expires_at) VALUES (?, ?, ?, ?, ?)`,
  ).run(
    createHash("sha256").update(otherToken).digest("hex"),
    otherBidanId,
    now,
    now,
    new Date(Date.now() + 3600_000).toISOString(),
  );
  const otherCookie = sessionCookie(otherToken).split(";")[0];
  const otherBidan = findUserById(otherBidanId) as UserRow;
  assert(!!otherBidan, "bidan posyandu lain dibuat");

  // GET draf: kontrak bahasa Indonesia tanpa kode teknis mentah.
  const getRes = await req(
    app,
    "GET",
    `/api/tasks/${taskA.id}/reminder-draft`,
    cookie,
  );
  assertHttp(getRes.status === 200, "baca draf", getRes);
  const getBody = await jsonBody(getRes);
  assert(
    getBody.ok &&
      getBody.draf.status === "Menunggu persetujuan bidan" &&
      getBody.draf.sumber === "Draf dari agen" &&
      getBody.draf.alasan_tindak_lanjut === "Penimbangan belum tercatat" &&
      getBody.draf.prioritas === taskA.priority_score &&
      getBody.draf.pengiriman.includes("belum ada pesan masuk outbox"),
    "respons draf siap pakai UI dengan istilah Indonesia",
  );
  assert(
    !JSON.stringify(getBody).includes("PENDING_MIDWIFE_APPROVAL") &&
      !JSON.stringify(getBody).includes("LLM_TOOL") &&
      !JSON.stringify(getBody).includes("—"),
    "tidak ada kode teknis mentah atau long dash bocor",
  );

  // Scope posyandu lain ditolak di semua aksi (GET, PUT, tolak, setujui).
  for (const [method, path, body] of [
    ["GET", `/api/tasks/${taskA.id}/reminder-draft`, undefined],
    ["PUT", `/api/tasks/${taskA.id}/reminder-draft`, { priority_score: 99 }],
    ["POST", `/api/tasks/${taskA.id}/reminder-draft/reject`, {}],
    ["POST", `/api/tasks/${taskA.id}/reminder-draft/approve`, {}],
  ] as const) {
    const res = await req(app, method, path, otherCookie, body);
    assertHttp(res.status === 404, "scope posyandu lain ditolak", res);
    await res.arrayBuffer();
  }
  for (const fn of [
    () => getReminderDraft(otherBidan, taskA.id),
    () =>
      getWorkflowService().editReminderDraft(otherBidan, taskA.id, {
        priority_score: 99,
      }),
    () => getWorkflowService().rejectReminderDraft(otherBidan, taskA.id, "x"),
  ]) {
    let status = 0;
    try {
      fn();
    } catch (e: any) {
      status = e.status ?? 0;
    }
    assert(status === 404, "service menolak bidan posyandu lain");
  }

  // Peran kader ditolak di rute bidan, dan input edit invalid ditolak.
  const kaderLogin = await postJson(app, "/api/auth/demo-login", {
    username: "kader1",
  });
  assertHttp(kaderLogin.status === 200, "login demo kader", kaderLogin);
  const kaderForbidden = await req(
    app,
    "GET",
    `/api/tasks/${taskA.id}/reminder-draft`,
    cookieOf(kaderLogin),
  );
  assertHttp(
    kaderForbidden.status === 403,
    "kader tidak boleh review draf",
    kaderForbidden,
  );
  await kaderForbidden.arrayBuffer();
  for (const [body, expected] of [
    [{ text: "   " }, 400],
    [{}, 400],
    [{ priority_score: 101 }, 422],
    [{ text: "x".repeat(1001) }, 400],
  ] as const) {
    const res = await req(
      app,
      "PUT",
      `/api/tasks/${taskD.id}/reminder-draft`,
      cookie,
      body,
    );
    assertHttp(
      res.status === expected,
      `validasi edit ${JSON.stringify(body).slice(0, 40)}`,
      res,
    );
    await res.arrayBuffer();
  }
  assert(
    listMessages(posyanduId).length === 0,
    "input invalid tidak mengirim pesan",
  );

  // ── Edit teks + prioritas ─────────────────────────────────────────────
  const editedText =
    "Assalamu'alaikum Ibu, pengingat layanan balita dari Posyandu. Silakan hubungi bidan untuk informasi layanan. Terima kasih.";
  const editRes = await req(
    app,
    "PUT",
    `/api/tasks/${taskA.id}/reminder-draft`,
    cookie,
    { text: editedText, priority_score: 88 },
  );
  assertHttp(editRes.status === 200, "edit draf + prioritas", editRes);
  const editBody = await jsonBody(editRes);
  assert(
    editBody.draf.draf === editedText &&
      editBody.draf.prioritas === 88 &&
      editBody.draf.status === "Sudah diedit bidan" &&
      editBody.draf.sumber === "Diedit bidan" &&
      editBody.draf.diedit_oleh === "Bidan Penanggung Jawab" &&
      !!editBody.draf.diedit_pada,
    "edit tersimpan dan tercatat",
  );
  assert(listMessages(posyanduId).length === 0, "edit tidak mengirim pesan");
  const edits = listRecentAudit(posyanduId, 100).filter(
    (a) => a.action === "REMINDER_DRAFT_EDITED",
  );
  assert(edits.length === 1, "audit edit tercatat");

  // ── Setujui lewat jalur persetujuan yang ada: hanya sekarang outbox ───
  const approveRes = await req(
    app,
    "POST",
    `/api/tasks/${taskA.id}/reminder-draft/approve`,
    cookie,
    {},
  );
  assertHttp(approveRes.status === 200, "setujui draf", approveRes);
  const approveBody = await jsonBody(approveRes);
  assert(
    approveBody.ok &&
      approveBody.delivered === 0 &&
      approveBody.queued > 0 &&
      approveBody.provider === "simulated" &&
      approveBody.pengiriman_label.includes("outbox simulasi") &&
      approveBody.pengiriman_label.includes("belum terkirim") &&
      approveBody.draf.status === "Disetujui bidan",
    "persetujuan menghasilkan label outbox simulasi yang jujur",
  );
  const messagesAfterApprove = listMessages(posyanduId);
  const parentMsg = messagesAfterApprove.find(
    (m) => m.task_id === taskA.id && m.template_code === "REMINDER_PARENT",
  );
  assert(!!parentMsg, "pesan ibu masuk outbox sesudah persetujuan");
  assert(
    parentMsg.rendered_body === editedText &&
      parentMsg.status === "QUEUED_SIMULATED" &&
      parentMsg.channel === "SIMULATED_WHATSAPP" &&
      parentMsg.sent_at === null,
    "outbox memakai teks hasil edit bidan dan berlabel simulasi",
  );
  const actions = listRecentAudit(posyanduId, 100).map((a) => a.action);
  assert(
    actions.includes("REMINDER_DRAFT_APPROVED") &&
      actions.includes("TASK_APPROVED") &&
      actions.includes("TASK_DISPATCHED"),
    "persetujuan & dispatch tercatat di audit",
  );
  const editAfterApprove = await req(
    app,
    "PUT",
    `/api/tasks/${taskA.id}/reminder-draft`,
    cookie,
    { text: "Ubah lagi" },
  );
  assertHttp(
    editAfterApprove.status === 409,
    "edit setelah setujui ditolak",
    editAfterApprove,
  );
  await editAfterApprove.arrayBuffer();

  // ── Tolak usulan: tidak dispatch dan tidak masuk outbox ───────────────
  const countBeforeReject = listMessages(posyanduId).length;
  const rejectReason = "Data perlu diverifikasi bidan dulu";
  const rejectRes = await req(
    app,
    "POST",
    `/api/tasks/${taskB.id}/reminder-draft/reject`,
    cookie,
    { reason: rejectReason },
  );
  assertHttp(rejectRes.status === 200, "tolak usulan", rejectRes);
  const rejectBody = await jsonBody(rejectRes);
  assert(
    rejectBody.draf.status === "Ditolak bidan" &&
      rejectBody.draf.alasan_penolakan === rejectReason &&
      rejectBody.draf.pengiriman.includes("tidak ada pesan masuk outbox"),
    "penolakan menghasilkan status dan alasan bahasa Indonesia",
  );
  assert(
    listMessages(posyanduId).length === countBeforeReject,
    "penolakan tidak membuat pesan outbox",
  );
  const rejectAudit = listRecentAudit(posyanduId, 100).find(
    (a) => a.action === "REMINDER_DRAFT_REJECTED",
  );
  assert(
    rejectAudit?.decision_reason === rejectReason,
    "alasan penolakan tercatat di audit trail",
  );
  const approveRejected = await req(
    app,
    "POST",
    `/api/tasks/${taskB.id}/reminder-draft/approve`,
    cookie,
    {},
  );
  assertHttp(
    approveRejected.status === 409,
    "setujui draf ditolak ditolak",
    approveRejected,
  );
  await approveRejected.arrayBuffer();
  const legacyApproveRejected = await postJson(
    app,
    `/api/tasks/${taskB.id}/approve`,
    { action: "APPROVE" },
    cookie,
  );
  assertHttp(
    legacyApproveRejected.status === 409,
    "rute approve lama tidak mendispatch usulan yang ditolak",
    legacyApproveRejected,
  );
  await legacyApproveRejected.arrayBuffer();
  assert(
    listMessages(posyanduId).length === countBeforeReject,
    "penolakan tetap tidak mengirim pesan",
  );

  // ── Rute approve-dispatch lama memakai draf yang disetujui ────────────
  const legacyRes = await req(
    app,
    "POST",
    `/api/tasks/${taskC.id}/approve-dispatch`,
    cookie,
    {},
  );
  assertHttp(legacyRes.status === 200, "approve-dispatch lama", legacyRes);
  const legacyBody = await jsonBody(legacyRes);
  assert(
    legacyBody.delivered === 0 &&
      legacyBody.queued > 0 &&
      legacyBody.provider === "simulated" &&
      legacyBody.pengiriman_label.includes("belum terkirim"),
    "approve-dispatch lama juga jujur soal outbox simulasi",
  );
  const parentC = listMessages(posyanduId).find(
    (m) => m.task_id === taskC.id && m.template_code === "REMINDER_PARENT",
  );
  assert(
    parentC?.rendered_body === taskC.reminder_draft,
    "approve-dispatch lama memakai teks draf kanonis",
  );

  // ── approve + dispatch siklus memakai draf ────────────────────────────
  const approveOnly = await postJson(
    app,
    `/api/tasks/${taskD.id}/approve`,
    { action: "APPROVE" },
    cookie,
  );
  assertHttp(approveOnly.status === 200, "approve tanpa dispatch", approveOnly);
  await approveOnly.arrayBuffer();
  assert(
    !listMessages(posyanduId).some((m) => m.task_id === taskD.id),
    "approve saja belum memasukkan pesan ke outbox",
  );
  const cycleDispatch = await req(
    app,
    "POST",
    `/api/cycles/${llm.cycleId}/dispatch`,
    cookie,
    {},
  );
  assertHttp(cycleDispatch.status === 200, "dispatch siklus", cycleDispatch);
  await cycleDispatch.arrayBuffer();
  const parentD = listMessages(posyanduId).find(
    (m) => m.task_id === taskD.id && m.template_code === "REMINDER_PARENT",
  );
  assert(
    parentD?.rendered_body === taskD.reminder_draft &&
      parentD.status === "QUEUED_SIMULATED",
    "dispatch siklus memakai draf yang disetujui",
  );

  // Audit trail UI: semua aksi bidan berlabel manusia, bukan kode mentah.
  const labels = toAuditTrail(posyanduId).map((a) => a.action_label);
  assert(
    labels.includes("Draf pengingat diedit bidan") &&
      labels.includes("Usulan pengingat ditolak bidan") &&
      labels.includes("Draf pengingat disetujui bidan"),
    "audit trail punya label bahasa Indonesia untuk semua aksi bidan",
  );
  assert(
    !labels.some((l) => l.includes("_") || l.includes("—")),
    "tidak ada kode teknis mentah atau long dash di label audit",
  );

  console.log("SCENARIO-OK");
}

await main();
