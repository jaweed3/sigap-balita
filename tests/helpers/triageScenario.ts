/**
 * Skenario integrasi UNIDA-533 (subprocess DB temp): triage dua jalur
 * pada fallback deterministik dan mode LLM, persistensi tugas hanya dari
 * jalur kunjungan, daftar verifikasi lewat /api/summary, dan penolakan
 * alias verifikasi di tool propose dan draft.
 * Mencetak SCENARIO-OK bila semua asersi lolos.
 */
import {
  SEED_POSYANDU_ID,
  resetAndSeed,
} from "@server/modules/demo/service/seedService";
import { importBundle } from "@server/modules/imports/service/importService";
import { DeterministicAgentOrchestrator } from "@server/modules/agent/service/agentService";
import { LlmAgentOrchestrator } from "@server/modules/agent/service/llmAgentService";
import { createApp } from "@server/app";
import { getAgentRun } from "@server/modules/cycles/repository/cycles/agentRuns";
import { listToolCalls } from "@server/modules/cycles/repository/cycles/agentRuns";
import { listTasksForCycle } from "@server/modules/cycles/repository/cycles/kaderTasks";
import { listReferralsForCycle } from "@server/modules/cycles/repository/cycles/referrals";
import {
  getAgentTrace,
  getSummary,
} from "@server/modules/summary/service/summaryService";
import { describeToolCall } from "@server/modules/agent/domain/agentTrace";
import type { ScanTriageView } from "@server/modules/summary/service/summary/dashboardSummary";
import {
  createRerunImportRun,
  getImportRun,
} from "@server/modules/imports/repository/imports";
import { findUserByRole } from "@server/modules/users/repository/users";
import { postJson, cookieOf } from "./scenarioHttp";

function assert(cond: boolean, label: string): void {
  if (!cond) throw new Error(`ASSERT GAGAL: ${label}`);
}

const PERIOD = "2026-12";
const CHILDREN_HEADER =
  "child_alias,child_name_synthetic,date_of_birth,sex,mother_name_synthetic,mother_phone,rt_rw,dasawisma,has_kia_book,birth_weight_kg,posyandu_status";
const MEAS_HEADER =
  "child_alias,period,measured_date,weight_kg,height_cm,source,status_marker_from_source";
const IMM_HEADER = "child_alias,antigen,dose_status,date_given,due_date,place";

const aliases = [
  "BAL-9501", // lengkap, berat turun → perlu kunjungan
  "BAL-9502", // tanpa catatan timbang → verifikasi data
  "BAL-9503", // catatan terakhir terlalu basi → verifikasi data
  "BAL-9504", // duplikat dan konflik pada periode sama → verifikasi data
  "BAL-9505", // bersih → tidak masuk keduanya
  "BAL-9506", // BGM pada data lengkap → review bidan (rujukan), bukan tugas
];
const childRow = (alias: string) =>
  `${alias},Anak Rahasia ${alias},2024-03-10,L,Ibu Rahasia ${alias},628111000950,RT 01/RW 05,Melati 1,YA,3.10,ACTIVE`;
const measRow = (
  alias: string,
  period: string,
  kg: string,
  day = "15",
  marker = "NORMAL",
) => `${alias},${period},${period}-${day},${kg},82.5,POSYANDU,${marker}`;
const immRow = (alias: string) =>
  `${alias},BCG,GIVEN,2024-04-12,2024-04-10,POSYANDU`;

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

function summaryOf(outputSummary: unknown): ScanTriageView {
  const out = JSON.parse(String(outputSummary));
  assert(!!out.triage, "output_summary memuat triage");
  return {
    needs_visit: out.triage.needs_visit,
    needs_verification: out.triage.needs_verification,
    verification_items: out.triage.verification_items,
  };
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
      measurementsCsv: [
        MEAS_HEADER,
        measRow("BAL-9501", "2026-11", "9.30"),
        measRow("BAL-9501", "2026-12", "9.20"),
        measRow("BAL-9503", "2026-08", "8.50"),
        measRow("BAL-9504", "2026-12", "9.50", "10"),
        measRow("BAL-9504", "2026-12", "11.50", "20"),
        measRow("BAL-9505", "2026-11", "9.30"),
        measRow("BAL-9505", "2026-12", "9.50"),
        measRow("BAL-9506", "2026-11", "12.00"),
        measRow("BAL-9506", "2026-12", "12.10", "15", "BGM"),
      ].join("\n"),
      immunizationsCsv: [IMM_HEADER, ...aliases.map(immRow)].join("\n"),
    },
  });
  assert(imported.inserted, "impor data uji masuk");

  const input = (importRunId: string) => ({
    posyanduId,
    importRunId,
    period: PERIOD,
    triggeredByUserId: bidan!.id,
  });

  // ── Fallback deterministik: patokan dua jalur ─────────────────────────
  const fallback = await new DeterministicAgentOrchestrator().runScan(
    input(imported.importRunId),
  );
  const fallbackTasks = listTasksForCycle(fallback.cycleId);
  const fallbackTriage = summaryOf(
    getAgentRun(fallback.agentRunId)?.output_summary,
  );
  const verificationAliases = ["BAL-9502", "BAL-9503", "BAL-9504"];
  assert(
    fallbackTasks.some((t) => t.child_alias === "BAL-9501") &&
      !fallbackTasks.some((t) => t.child_alias === "BAL-9505") &&
      !fallbackTasks.some((t) => verificationAliases.includes(t.child_alias)),
    "tugas fallback hanya dari jalur perlu kunjungan",
  );
  // 48 balita seed tetap ikut dihitung; enam alias uji menambah dua perlu
  // kunjungan (BAL-9501, BAL-9506/BGM) dan tiga perlu verifikasi data.
  assert(
    fallbackTriage.needs_visit === 50 &&
      fallbackTriage.needs_verification === 3,
    `fallback membagi 50 perlu kunjungan dan 3 perlu verifikasi (${fallbackTriage.needs_visit}, ${fallbackTriage.needs_verification})`,
  );
  assert(
    fallback.verification
      .map((v) => v.child_alias)
      .sort()
      .join(",") === "BAL-9502,BAL-9503,BAL-9504",
    "daftar verifikasi fallback berisi tiga alias yang tepat",
  );
  assert(
    listReferralsForCycle(fallback.cycleId).some(
      (r) => r.child_alias === "BAL-9506",
    ),
    "BGM pada data lengkap tetap kandidat review bidan",
  );
  const fallbackScanStep = listToolCalls(fallback.agentRunId).find(
    (s) => s.tool_name === "scan_missing_services",
  );
  assert(!!fallbackScanStep, "jejak fallback mencatat scan_missing_services");
  const fallbackOut = JSON.parse(fallbackScanStep.output_summary);
  assert(
    fallbackOut.needs_visit === 50 && fallbackOut.needs_verification === 3,
    "jejak fallback mencatat kedua jalur",
  );

  // ── Mode LLM dengan chat palsu ────────────────────────────────────────
  const sourceRun = getImportRun(imported.importRunId, posyanduId);
  const rerunImportId = createRerunImportRun({
    id: crypto.randomUUID(),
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
          "propose_home_visit_queue",
          {
            period: PERIOD,
            items: [
              { child_alias: "BAL-9502" },
              { child_alias: "BAL-9501" },
              { child_alias: "BAL-9506" },
              { child_alias: "BAL-9504" },
              { child_alias: "BAL-KARANGAN" },
              { child_alias: "BAL-9501" },
            ],
          },
        ],
      ]);
    } else if (turn === 4) {
      response = toolResp([
        ["draft_reminder_message", { period: PERIOD, child_alias: "BAL-9503" }],
        ["draft_reminder_message", { period: PERIOD, child_alias: "BAL-9501" }],
      ]);
    } else {
      response = textResp(
        "Ringkasan untuk bidan: satu anak perlu kunjungan, tiga anak perlu verifikasi data.",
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
    maxIterations: 7,
  }).runScan(input(rerunImportId));

  const modelMessages = chatBodies.flatMap((b) =>
    b.messages.filter((m: any) => m.role === "tool").map((m: any) => m.content),
  );
  const allToolText = JSON.stringify(modelMessages).toLowerCase();
  assert(
    !allToolText.includes("anak rahasia") &&
      !allToolText.includes("ibu rahasia") &&
      !allToolText.includes("628111000950"),
    "model tidak menerima nama, NIK, atau nomor ibu",
  );
  const scanMessage = modelMessages.find((c: string) =>
    c.includes("verification_shown"),
  );
  assert(!!scanMessage, "hasil scan dua jalur dikembalikan ke model");
  const scanResult = JSON.parse(scanMessage);
  assert(
    scanResult.summary.needs_visit === 50 &&
      scanResult.summary.needs_verification === 3,
    "ringkasan dua jalur terlihat di output scan_missing_services",
  );
  assert(
    scanResult.ringkasan.includes("perlu kunjungan") &&
      scanResult.ringkasan.includes("perlu verifikasi data") &&
      !scanResult.ringkasan.includes("—"),
    "ringkasan bahasa bidan tanpa long dash",
  );
  assert(
    scanResult.verification_shown.some((v: any) =>
      v.reasons.join(" ").includes("Belum ada catatan timbang"),
    ) &&
      scanResult.verification_shown.some((v: any) =>
        v.reasons.join(" ").includes("terlalu lama"),
      ) &&
      scanResult.verification_shown.some((v: any) =>
        v.reasons.join(" ").includes("saling bertentangan"),
      ),
    "alasan verifikasi menyebut data yang kurang atau bertentangan",
  );

  const proposeMessage = modelMessages.find((c: string) =>
    c.includes('"rejected"'),
  );
  assert(!!proposeMessage, "hasil propose dikembalikan ke model");
  const proposal = JSON.parse(proposeMessage);
  assert(
    proposal.queue.map((q: any) => q.child_alias).join(",") === "BAL-9501",
    "hanya alias jalur kunjungan diterima",
  );
  const byAlias = new Map(
    proposal.rejected.map((r: any) => [r.child_alias, r.code]),
  );
  assert(
    byAlias.get("BAL-9502") === "NEEDS_VERIFICATION" &&
      byAlias.get("BAL-9504") === "NEEDS_VERIFICATION" &&
      byAlias.get("BAL-9506") === "BGM_ONLY" &&
      byAlias.get(undefined) === "UNKNOWN_ALIAS",
    "alias verifikasi, BGM saja, dan karangan ditolak dengan kode tepat",
  );
  const rejectMessages = modelMessages.filter((c: string) =>
    c.includes("DRAFT_REJECTED"),
  );
  assert(rejectMessages.length === 1, "draf verifikasi ditolak");
  assert(
    JSON.parse(rejectMessages[0]).rejection.code === "NEEDS_VERIFICATION",
    "draf menolak alias verifikasi dengan kode NEEDS_VERIFICATION",
  );

  // ── Fallback dan LLM identik ──────────────────────────────────────────
  const llmTasks = listTasksForCycle(llm.cycleId);
  assert(
    !llmTasks.some((t) => verificationAliases.includes(t.child_alias)),
    "LLM tidak membuat tugas untuk jalur verifikasi",
  );
  const taskKey = (t: any) =>
    JSON.stringify({
      child_id: t.child_id,
      assigned_kader_id: t.assigned_kader_id,
      priority_score: t.priority_score,
      reason_flags: t.reason_flags,
      status: t.status,
    });
  assert(
    JSON.stringify(llmTasks.map(taskKey)) ===
      JSON.stringify(fallbackTasks.map(taskKey)),
    "tugas LLM identik dengan fallback",
  );
  const llmTriage = summaryOf(getAgentRun(llm.agentRunId)?.output_summary);
  assert(
    JSON.stringify(llmTriage) === JSON.stringify(fallbackTriage),
    "pembagian jalur LLM identik dengan fallback",
  );
  assert(
    JSON.stringify(llm.verification) === JSON.stringify(fallback.verification),
    "daftar verifikasi keduanya identik",
  );
  const llmScanStep = listToolCalls(llm.agentRunId).find(
    (s) => s.tool_name === "scan_missing_services",
  );
  assert(!!llmScanStep, "jejak LLM mencatat scan_missing_services");
  const llmOut = JSON.parse(llmScanStep.output_summary);
  assert(
    llmOut.needs_visit === fallbackOut.needs_visit &&
      llmOut.needs_verification === fallbackOut.needs_verification,
    "jejak LLM dan fallback mencatat jumlah perlu kunjungan dan verifikasi yang sama",
  );
  const trace = describeToolCall(llmScanStep.tool_name, llmOut, {
    taskCount: llmTasks.length,
    referralPending: 1,
  });
  assert(
    trace.facts.some(
      (f) => f.label === "Anak perlu verifikasi data" && f.value === 3,
    ) &&
      trace.facts.some(
        (f) =>
          f.label === "Anak perlu kunjungan atau review bidan" &&
          f.value === 50,
      ) &&
      !trace.description.includes("—"),
    "jejak menerjemahkan kedua jalur ke bahasa bidan tanpa long dash",
  );

  // ── Daftar verifikasi terlihat bidan lewat jalur summary yang ada ─────
  const summary = getSummary(bidan!) as any;
  assert(
    summary.scan_triage.needs_visit === 50 &&
      summary.scan_triage.needs_verification === 3 &&
      summary.scan_triage.verification_items.length === 3,
    "summary bidan memuat daftar verifikasi dengan kontrak bersama",
  );
  assert(
    !JSON.stringify(summary.scan_triage).includes("—") &&
      !JSON.stringify(summary.scan_triage)
        .toLowerCase()
        .includes("anak rahasia"),
    "daftar verifikasi bebas long dash dan PII",
  );
  const tracePage = getAgentTrace(bidan!);
  assert(
    tracePage.toolCalls.some(
      (tc: any) =>
        tc.step?.title === "Layanan terlewat dan kualitas data dipindai",
    ),
    "halaman jejak agen menampilkan langkah triage dua jalur",
  );

  const app = createApp();
  const login = await postJson(app, "/api/auth/demo-login", {
    username: "bidan",
  });
  assert(login.status === 200, "login demo bidan");
  const summaryRes = await app.handle(
    new Request("http://localhost/api/summary", {
      headers: { cookie: cookieOf(login) },
    }),
  );
  assert(summaryRes.status === 200, "GET /api/summary berhasil");
  const summaryBody: any = await summaryRes.json();
  assert(
    summaryBody.scan_triage?.needs_visit === 50 &&
      summaryBody.scan_triage?.needs_verification === 3 &&
      summaryBody.scan_triage?.verification_items.length === 3,
    "HTTP /api/summary menyajikan daftar verifikasi untuk bidan",
  );

  console.log("SCENARIO-OK");
}

await main();
