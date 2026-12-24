/**
 * Skenario integrasi UNIDA-534 (subprocess DB temp): ringkasan efisiensi
 * transparan dihitung server dari capacity_queue yang sudah ada dan register,
 * identik antara fallback deterministik dan LLM, tampil di /summary, serta
 * menyusul perubahan kapasitas bidan tanpa klaim dampak lapangan terukur.
 */
import { db, json } from "@server/infrastructure/db";
import {
  SEED_POSYANDU_ID,
  resetAndSeed,
} from "@server/modules/demo/service/seedService";
import { importBundle } from "@server/modules/imports/service/importService";
import { DeterministicAgentOrchestrator } from "@server/modules/agent/service/agentService";
import { LlmAgentOrchestrator } from "@server/modules/agent/service/llmAgentService";
import { updateScanConfig } from "@server/modules/settings/service/bidanSettingsService";
import { getSummary } from "@server/modules/summary/service/summaryService";
import {
  getAgentRun,
  listToolCalls,
} from "@server/modules/cycles/repository/cycles/agentRuns";
import {
  createRerunImportRun,
  getImportRun,
} from "@server/modules/imports/repository/imports";
import { findUserByRole } from "@server/modules/users/repository/users";
import { listChildren } from "@server/modules/children/repository/children";
import {
  EFFICIENCY_SIMULATION_LABEL,
  type CapacityQueue,
  type EfficiencySummary,
} from "@shared/types";

function assert(cond: boolean, label: string): void {
  if (!cond) throw new Error(`ASSERT GAGAL: ${label}`);
}

interface ScanOutput {
  capacity_queue: CapacityQueue;
  efficiency_summary: EfficiencySummary;
}

function scanOutputOf(agentRunId: string): ScanOutput {
  const raw = getAgentRun(agentRunId)?.output_summary;
  const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
  assert(
    !!parsed?.capacity_queue && !!parsed?.efficiency_summary,
    "output run menyimpan capacity_queue dan efficiency_summary",
  );
  return parsed as ScanOutput;
}

function registeredInPeriod(posyanduId: string, period: string): number {
  return listChildren(posyanduId).filter(
    (c) => c.status === "ACTIVE" && c.date_of_birth <= `${period}-01`,
  ).length;
}

function assertConsistency(
  out: ScanOutput,
  posyanduId: string,
  period: string,
  label: string,
): void {
  const eff = out.efficiency_summary;
  const registered = registeredInPeriod(posyanduId, period);
  const active = out.capacity_queue.summary.active_count;
  const saved = registered - active;
  assert(eff.period === period, `${label}: periode mengikuti run`);
  assert(
    eff.targeted_visits === active,
    `${label}: terarah sama dengan active_count`,
  );
  assert(
    eff.blanket_visits === registered,
    `${label}: menyeluruh sama dengan balita aktif terdaftar pada periode`,
  );
  assert(eff.visits_saved === saved, `${label}: selisih dapat ditelusur`);
  assert(
    eff.savings_percent === Math.round((saved / registered) * 1000) / 10,
    `${label}: persentase penghematan terdefinisi`,
  );
  assert(eff.minutes_per_visit === 30, `${label}: asumsi menit eksplisit`);
  assert(
    eff.targeted_hours === (active * 30) / 60 &&
      eff.blanket_hours === (registered * 30) / 60 &&
      eff.hours_saved === (saved * 30) / 60,
    `${label}: jam kader linier terhadap kunjungan dan menit`,
  );
  assert(
    eff.simulation_label === EFFICIENCY_SIMULATION_LABEL &&
      eff.simulation_label.includes("bukan dampak terukur di lapangan"),
    `${label}: label simulasi jujur`,
  );
  assert(
    eff.blanket_definition.includes("balita aktif terdaftar") &&
      eff.assumptions.join(" ").includes("30 menit per kunjungan") &&
      eff.assumptions.join(" ").includes("data demo sintetis"),
    `${label}: asumsi tampil di kontrak data`,
  );
  const text = JSON.stringify(eff);
  assert(
    !text.includes("—") && !text.includes("–"),
    `${label}: bebas long dash`,
  );
  assert(
    !text.includes("Anak Rahasia") &&
      !text.includes("Ibu Rahasia") &&
      !text.includes("628111000532"),
    `${label}: bebas PII`,
  );
}

const PERIOD = "2026-11";
const CHILDREN_HEADER =
  "child_alias,child_name_synthetic,date_of_birth,sex,mother_name_synthetic,mother_phone,rt_rw,dasawisma,has_kia_book,birth_weight_kg,posyandu_status";
const MEAS_HEADER =
  "child_alias,period,measured_date,weight_kg,height_cm,source,status_marker_from_source";
const IMM_HEADER = "child_alias,antigen,dose_status,date_given,due_date,place";

const childRow = (alias: string, rt: string) =>
  `${alias},Anak Rahasia ${alias},2024-03-10,L,Ibu Rahasia ${alias},628111000534,${rt},Melati 1,YA,3.10,ACTIVE`;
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

async function main(): Promise<void> {
  await resetAndSeed();
  const bidan = findUserByRole(SEED_POSYANDU_ID, "BIDAN");
  assert(!!bidan, "bidan seed ditemukan");
  const posyanduId = bidan!.posyandu_id;

  // Kapasitas 1 kunjungan per kader (2 kader seed) agar terjadi overflow.
  updateScanConfig(bidan!, { weekly_visit_capacity_per_kader: 1 });

  const cases: [string, string, string][] = [
    ["BAL-5341", "RT 01/RW 05", "100"],
    ["BAL-5342", "RT 01/RW 05", "75"],
    ["BAL-5343", "RT 02/RW 05", "50"],
    ["BAL-5344", "RT 02/RW 05", "20"],
  ];
  const imported = await importBundle({
    posyanduId,
    uploadedBy: bidan!.id,
    period: PERIOD,
    files: {
      childrenCsv: [
        CHILDREN_HEADER,
        ...cases.map(([alias, rt]) => childRow(alias, rt)),
      ].join("\n"),
      measurementsCsv: [
        MEAS_HEADER,
        ...cases.flatMap(([alias, , score]) => [
          measRow(alias, "2026-10", "9.50"),
          ...(Number(score) >= 20
            ? [measRow(alias, "2026-11", Number(score) >= 75 ? "9.30" : "9.50")]
            : []),
        ]),
      ].join("\n"),
      immunizationsCsv: [IMM_HEADER].join("\n"),
    },
  });
  assert(imported.inserted, "impor uji efisiensi masuk");

  const runInput = (importRunId: string) => ({
    posyanduId,
    importRunId,
    period: PERIOD,
    triggeredByUserId: bidan!.id,
  });

  const fallback = await new DeterministicAgentOrchestrator().runScan(
    runInput(imported.importRunId),
  );
  const fallbackOut = scanOutputOf(fallback.agentRunId);
  assertConsistency(fallbackOut, posyanduId, PERIOD, "fallback");
  assert(
    fallbackOut.efficiency_summary.targeted_visits === 2 &&
      fallbackOut.efficiency_summary.blanket_visits > 2,
    "kapasitas 1 per kader menghasilkan antrean aktif 2 dari populasi lebih besar",
  );

  const sourceRun = getImportRun(imported.importRunId, posyanduId);
  assert(!!sourceRun, "import run ditemukan");
  const rerunImportId = createRerunImportRun({
    id: crypto.randomUUID(),
    posyanduId,
    uploadedBy: bidan!.id,
    period: PERIOD,
    source: sourceRun!,
    now: new Date().toISOString(),
  });

  const modelMessages: Record<string, unknown>[] = [];
  let turn = 0;
  const fetchFn = async (_url: unknown, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body));
    if (turn === 0) modelMessages.push(...body.messages);
    turn++;
    const msg = body.messages[body.messages.length - 1];
    let response: unknown;
    if (turn === 1) {
      response = toolResp([["compute_skdn", { period: PERIOD }]]);
    } else if (turn === 2) {
      response = toolResp([["scan_missing_services", { period: PERIOD }]]);
    } else if (turn === 3) {
      const aliases = fallbackOut.capacity_queue.active_queue
        .concat(fallbackOut.capacity_queue.waitlist)
        .map((i) => i.child_alias);
      response = toolResp([
        [
          "propose_home_visit_queue",
          {
            period: PERIOD,
            items: aliases.map((a: string) => ({ child_alias: a })),
          },
        ],
      ]);
    } else {
      response = textResp(
        "Kapasitas kader terbatas. Ringkasan efisiensi dihitung server dari antrean aktif dan daftar tunggu sebagai estimasi simulasi.",
      );
    }
    if (msg?.role === "tool") modelMessages.push(msg);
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
  }).runScan(runInput(rerunImportId));

  const llmOut = scanOutputOf(llm.agentRunId);
  assert(
    JSON.stringify(llmOut.efficiency_summary) ===
      JSON.stringify(fallbackOut.efficiency_summary),
    "ringkasan efisiensi LLM identik persis dengan fallback deterministik",
  );
  assertConsistency(llmOut, posyanduId, PERIOD, "LLM");
  const allToModel = JSON.stringify(modelMessages);
  assert(
    !allToModel.includes("Anak Rahasia") &&
      !allToModel.includes("Ibu Rahasia") &&
      !allToModel.includes("628111000534"),
    "model tidak menerima PII baru",
  );

  const buildStep = listToolCalls(llm.agentRunId).find(
    (s) => s.tool_name === "build_home_visit_queue",
  );
  const buildOutput = JSON.parse(buildStep?.output_summary ?? "{}");
  assert(
    buildOutput.targeted_visits ===
      fallbackOut.efficiency_summary.targeted_visits &&
      buildOutput.blanket_visits ===
        fallbackOut.efficiency_summary.blanket_visits &&
      buildOutput.minutes_per_visit === 30,
    "jejak penyusunan tugas mencatat angka efisiensi yang sama",
  );

  const summary = getSummary(bidan!) as {
    capacity_queue: CapacityQueue;
    efficiency_summary: EfficiencySummary;
  };
  assert(
    JSON.stringify(summary.efficiency_summary) ===
      JSON.stringify(fallbackOut.efficiency_summary) &&
      JSON.stringify(summary.capacity_queue) ===
        JSON.stringify(fallbackOut.capacity_queue),
    "GET /summary menyajikan efficiency_summary yang konsisten dengan capacity_queue",
  );

  // Run lama sebelum UNIDA-534: tanpa efficiency_summary tersimpan, /summary
  // tetap menurunkan angka yang konsisten dengan capacity_queue.
  const rawOutput = getAgentRun(llm.agentRunId)?.output_summary as string;
  const legacyOutput = JSON.parse(rawOutput) as Record<string, unknown>;
  delete legacyOutput.efficiency_summary;
  db.query("UPDATE agent_runs SET output_summary = ? WHERE id = ?").run(
    json(legacyOutput),
    llm.agentRunId,
  );
  const legacySummary = getSummary(bidan!) as {
    capacity_queue: CapacityQueue;
    efficiency_summary: EfficiencySummary;
  };
  assertConsistency(
    {
      capacity_queue: legacySummary.capacity_queue,
      efficiency_summary: legacySummary.efficiency_summary,
    },
    posyanduId,
    PERIOD,
    "run lama",
  );
  db.query("UPDATE agent_runs SET output_summary = ? WHERE id = ?").run(
    rawOutput,
    llm.agentRunId,
  );

  // Ubah kapasitas bidan: kunjungan terarah bertambah, menyeluruh tetap,
  // dan estimasi jam mengikuti secara linier.
  updateScanConfig(bidan!, { weekly_visit_capacity_per_kader: 5 });
  const widerSource = getImportRun(imported.importRunId, posyanduId);
  const widerImportId = createRerunImportRun({
    id: crypto.randomUUID(),
    posyanduId,
    uploadedBy: bidan!.id,
    period: PERIOD,
    source: widerSource!,
    now: new Date().toISOString(),
  });
  const wider = await new DeterministicAgentOrchestrator().runScan(
    runInput(widerImportId),
  );
  const widerOut = scanOutputOf(wider.agentRunId);
  assertConsistency(widerOut, posyanduId, PERIOD, "kapasitas diperluas");
  assert(
    widerOut.efficiency_summary.targeted_visits >
      fallbackOut.efficiency_summary.targeted_visits &&
      widerOut.efficiency_summary.blanket_visits ===
        fallbackOut.efficiency_summary.blanket_visits &&
      widerOut.efficiency_summary.visits_saved <
        fallbackOut.efficiency_summary.visits_saved,
    "mengubah kapasitas mengubah kunjungan terarah dan penghematan",
  );
  assert(
    widerOut.efficiency_summary.targeted_hours ===
      (widerOut.efficiency_summary.targeted_visits * 30) / 60,
    "estimasi jam tetap linier setelah kapasitas diubah",
  );

  console.log("SCENARIO-OK");
}

await main();
