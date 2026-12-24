/**
 * Skenario integrasi UNIDA-532 (subprocess DB temp): antrean sadar kapasitas
 * dihitung server dari flag jalur kunjungan kanonis, identik pada fallback
 * deterministik dan LLM, tampil di output scan/propose, jejak, dan /summary,
 * serta menyusun ulang saat kapasitas bidan diubah.
 */
import {
  SEED_POSYANDU_ID,
  resetAndSeed,
} from "@server/modules/demo/service/seedService";
import { importBundle } from "@server/modules/imports/service/importService";
import { DeterministicAgentOrchestrator } from "@server/modules/agent/service/agentService";
import { LlmAgentOrchestrator } from "@server/modules/agent/service/llmAgentService";
import { updateScanConfig } from "@server/modules/settings/service/bidanSettingsService";
import { describeToolCall } from "@server/modules/agent/domain/agentTrace";
import { getSummary } from "@server/modules/summary/service/summaryService";
import {
  getAgentRun,
  listToolCalls,
} from "@server/modules/cycles/repository/cycles/agentRuns";
import { getCycle } from "@server/modules/cycles/repository/cycles/scanCycles";
import { listMessages } from "@server/modules/messages/repository/messages";
import {
  createRerunImportRun,
  getImportRun,
} from "@server/modules/imports/repository/imports";
import { findUserByRole } from "@server/modules/users/repository/users";

function assert(cond: boolean, label: string): void {
  if (!cond) throw new Error(`ASSERT GAGAL: ${label}`);
}

function capacityOf(agentRunId: string): any {
  const raw = getAgentRun(agentRunId)?.output_summary;
  const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
  return parsed?.capacity_queue ?? null;
}

const PERIOD = "2026-11";
const CHILDREN_HEADER =
  "child_alias,child_name_synthetic,date_of_birth,sex,mother_name_synthetic,mother_phone,rt_rw,dasawisma,has_kia_book,birth_weight_kg,posyandu_status";
const MEAS_HEADER =
  "child_alias,period,measured_date,weight_kg,height_cm,source,status_marker_from_source";
const IMM_HEADER = "child_alias,antigen,dose_status,date_given,due_date,place";

const childRow = (alias: string, rt: string) =>
  `${alias},Anak Rahasia ${alias},2024-03-10,L,Ibu Rahasia ${alias},628111000532,${rt},Melati 1,YA,3.10,ACTIVE`;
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
    ["BAL-5321", "RT 01/RW 05", "100"], // skor tertinggi, RT Kader 1
    ["BAL-5322", "RT 01/RW 05", "75"],
    ["BAL-5323", "RT 01/RW 05", "50"],
    ["BAL-5324", "RT 02/RW 05", "50"],
    ["BAL-5325", "RT 02/RW 05", "20"],
    ["BAL-5326", "RT 01/RW 05", "20"],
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
  assert(imported.inserted, "impor uji kapasitas masuk");

  const runInput = (importRunId: string) => ({
    posyanduId,
    importRunId,
    period: PERIOD,
    triggeredByUserId: bidan!.id,
  });

  const fallback = await new DeterministicAgentOrchestrator().runScan(
    runInput(imported.importRunId),
  );
  const fallbackOut = capacityOf(fallback.agentRunId);
  assert(!!fallbackOut, "fallback menyimpan capacity_queue di output run");
  assert(
    fallbackOut.summary.capacity_per_kader === 1 &&
      fallbackOut.summary.total_capacity === 2 &&
      fallbackOut.summary.active_count === 2 &&
      fallbackOut.summary.waitlist_count === fallbackOut.summary.eligible - 2,
    `kapasitas 1 per kader membagi aktif 2 dan sisanya waitlist (${JSON.stringify(fallbackOut.summary)})`,
  );
  assert(
    fallbackOut.active_queue[0].priority_score >=
      Math.max(...fallbackOut.waitlist.map((w: any) => w.priority_score)) ||
      fallbackOut.active_queue.every(
        (a: any) =>
          !fallbackOut.waitlist.some(
            (w: any) =>
              w.kader_user_id === a.kader_user_id &&
              w.priority_score > a.priority_score,
          ),
      ),
    "anak risiko tertinggi tidak kalah oleh risiko rendah pada kader yang sama",
  );
  assert(
    fallbackOut.active_queue.every(
      (i: any) => i.status === "ACTIVE_PENDING_MIDWIFE_APPROVAL",
    ) &&
      fallbackOut.waitlist.every((i: any) => i.status === "WAITLISTED_NO_TASK"),
    "status aktif dan waitlist eksplisit di kontrak data",
  );
  assert(
    fallbackOut.waitlist.every(
      (i: any) =>
        i.reason.includes("belum dibuatkan tugas aktif") &&
        !i.reason.includes("—"),
    ),
    "alasan waitlist bahasa bidan tanpa long dash",
  );
  assert(
    !JSON.stringify(fallbackOut).includes("Anak Rahasia") &&
      !JSON.stringify(fallbackOut).includes("628111000532"),
    "capacity_queue bebas nama anak dan nomor ibu",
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

  const modelMessages: any[] = [];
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
      const aliases = fallbackOut.active_queue
        .concat(fallbackOut.waitlist)
        .map((i: any) => i.child_alias);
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
        "Kapasitas kader terbatas. Sebagian anak masuk daftar tunggu terprioritas menunggu kapasitas dibuka atau persetujuan bidan.",
      );
    }
    // Simpan pesan tool terakhir untuk cek ringkasan kapasitas.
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

  const llmOut = capacityOf(llm.agentRunId);
  assert(
    JSON.stringify(llmOut) === JSON.stringify(fallbackOut),
    "susunan kapasitas LLM identik persis dengan fallback deterministik",
  );
  const toolTexts = modelMessages
    .filter((m) => m?.role === "tool")
    .map((m) => String(m.content));
  assert(
    toolTexts.some(
      (t) => t.includes('"capacity"') && t.includes("waitlist_count"),
    ),
    "output scan memuat ringkasan kapasitas",
  );
  assert(
    toolTexts.some((t) => t.includes('"WAITLISTED_NO_TASK"')),
    "output propose memuat daftar tunggu tanpa tugas aktif",
  );
  const allToModel = JSON.stringify(modelMessages);
  assert(
    !allToModel.includes("Anak Rahasia") &&
      !allToModel.includes("Ibu Rahasia") &&
      !allToModel.includes("628111000532"),
    "model hanya menerima alias tanpa nama atau nomor ibu",
  );

  const steps = listToolCalls(llm.agentRunId);
  const scanStep = steps.find((s) => s.tool_name === "scan_missing_services");
  assert(!!scanStep, "langkah scan tercatat");
  const scanSummary = JSON.parse(scanStep.output_summary);
  const trace = describeToolCall(scanStep.tool_name, scanSummary, {
    taskCount: 0,
    referralPending: 0,
  });
  assert(
    trace.facts.some(
      (f) => f.label === "Kapasitas per kader" && f.value === 1,
    ) &&
      trace.facts.some(
        (f) => f.label === "Anak muat antrean aktif" && f.value === 2,
      ) &&
      trace.facts.some((f) => f.label === "Anak masuk daftar tunggu") &&
      !trace.description.includes("—"),
    "jejak mencatat kapasitas tanpa long dash",
  );
  const buildStep = steps.find((s) => s.tool_name === "build_home_visit_queue");
  assert(
    !!buildStep && JSON.parse(buildStep.output_summary).waitlist_count > 0,
    "penyusunan tugas mencatat jumlah daftar tunggu",
  );

  const cycle = getCycle(llm.cycleId, posyanduId);
  assert(
    cycle?.status === "PENDING_MIDWIFE_APPROVAL" &&
      cycle?.dispatched_at === null,
    "siklus menunggu persetujuan bidan, tanpa dispatch",
  );
  assert(listMessages(posyanduId).length === 0, "tidak ada pesan terkirim");
  const summary = getSummary(bidan!) as any;
  assert(
    JSON.stringify(summary.capacity_queue) === JSON.stringify(fallbackOut),
    "GET /summary menyajikan capacity_queue siap UI",
  );

  // Ubah kapasitas bidan: antrean aktif bertambah dan waitlist menyusut.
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
  const widerOut = capacityOf(wider.agentRunId);
  assert(
    widerOut.summary.capacity_per_kader === 5 &&
      widerOut.summary.active_count > fallbackOut.summary.active_count &&
      widerOut.summary.waitlist_count < fallbackOut.summary.waitlist_count,
    "mengubah kapasitas menyusun ulang antrean",
  );
  assert(
    widerOut.active_queue[0].priority_score ===
      fallbackOut.active_queue[0].priority_score,
    "anak risiko tertinggi tetap berada di puncak antrean aktif",
  );
  assert(
    !JSON.stringify(widerOut).includes("—"),
    "seluruh teks kapasitas bebas long dash",
  );

  console.log("SCENARIO-OK");
}

await main();
