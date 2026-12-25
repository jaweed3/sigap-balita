/**
 * Skenario integrasi UNIDA-529: tool aksi propose_home_visit_queue lewat
 * LlmAgentOrchestrator dengan chat palsu (tanpa provider sungguhan),
 * dibandingkan dengan jalur fallback deterministik pada DB temp.
 * Mencetak SCENARIO-OK bila semua asersi lolos.
 */
import {
  SEED_POSYANDU_ID,
  resetAndSeed,
} from "@server/modules/demo/service/seedService";
import { importBundle } from "@server/modules/imports/service/importService";
import { DeterministicAgentOrchestrator } from "@server/modules/agent/service/agentService";
import { LlmAgentOrchestrator } from "@server/modules/agent/service/llmAgentService";
import { describeToolCall } from "@server/modules/agent/domain/agentTrace";
import { scanMissingServices } from "@server/modules/agent/domain/scan";
import { parseScanConfig } from "@server/modules/settings/domain/bidanSettings";
import { getCycle } from "@server/modules/cycles/repository/cycles/scanCycles";
import { listToolCalls } from "@server/modules/cycles/repository/cycles/agentRuns";
import { listTasksForCycle } from "@server/modules/cycles/repository/cycles/kaderTasks";
import { listMessages } from "@server/modules/messages/repository/messages";
import {
  createRerunImportRun,
  getImportRun,
} from "@server/modules/imports/repository/imports";
import {
  listChildren,
  listImmunizations,
  listMeasurements,
} from "@server/modules/children/repository/children";
import { findUserByRole } from "@server/modules/users/repository/users";
import { findPosyandu } from "@server/modules/shared/repository/posyandus";

function assert(cond: boolean, label: string): void {
  if (!cond) throw new Error(`ASSERT GAGAL: ${label}`);
}

const PERIOD = "2026-12";
const CHILDREN_HEADER =
  "child_alias,child_name_synthetic,date_of_birth,sex,mother_name_synthetic,mother_phone,rt_rw,dasawisma,has_kia_book,birth_weight_kg,posyandu_status";
const MEAS_HEADER =
  "child_alias,period,measured_date,weight_kg,height_cm,source,status_marker_from_source";
const IMM_HEADER = "child_alias,antigen,dose_status,date_given,due_date,place";

const childRow = (alias: string) =>
  `${alias},Anak ${alias},2024-03-10,L,Ibu ${alias},628111000000,RT 01/RW 05,Melati 1,YA,3.10,ACTIVE`;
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

  const aliases = ["BAL-9201", "BAL-9202", "BAL-9203"];
  const bundle = {
    posyanduId,
    uploadedBy: bidan!.id,
    period: PERIOD,
    files: {
      childrenCsv: [CHILDREN_HEADER, ...aliases.map(childRow)].join("\n"),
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
  };
  const imported = await importBundle(bundle);
  assert(imported.inserted, "impor awal masuk");

  const input = (importRunId: string) => ({
    posyanduId,
    importRunId,
    period: PERIOD,
    triggeredByUserId: bidan!.id,
  });

  // Jalur fallback deterministik: patokan antrean kanonis yang tidak boleh berubah.
  const fallback = await new DeterministicAgentOrchestrator().runScan(
    input(imported.importRunId),
  );
  const fallbackTasks = listTasksForCycle(fallback.cycleId);
  assert(fallbackTasks.length > 0, "fallback membuat tugas pending");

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

  const children = listChildren(posyanduId);
  const measurements = listMeasurements(posyanduId);
  const immunizations = listImmunizations(posyanduId);
  const scanConfig = parseScanConfig(findPosyandu(posyanduId)?.scan_config);
  const canonicalFlags = scanMissingServices({
    children,
    measurements,
    immunizations,
    period: PERIOD,
    weights: scanConfig.weights,
    absentMonthsTrigger: scanConfig.absentMonthsTrigger,
  });
  assert(canonicalFlags.length >= 2, "ada minimal dua flag kanonis");
  const [first, second] = canonicalFlags;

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
              {
                child_alias: second.child_alias,
                reason: "Karangan model yang harus diabaikan server",
              },
              { child_alias: first.child_alias },
              { child_alias: first.child_alias }, // duplikat
              { child_alias: "BAL-KARANGAN" }, // alias karangan
            ],
          },
        ],
      ]);
    } else {
      response = textResp(
        "Ringkasan untuk bidan: antrean usulan menunggu persetujuan bidan.",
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
      (t: any) => t.function.name === "propose_home_visit_queue",
    ),
    "tool terdaftar di payload LLM",
  );
  const toolContent = chatBodies[3].messages.find(
    (m: any) => m.role === "tool" && m.content.includes('"queue"'),
  )?.content;
  assert(!!toolContent, "hasil tool dikembalikan ke model");
  const proposal = JSON.parse(toolContent);
  assert(proposal.status === "PENDING_MIDWIFE_APPROVAL", "hasil tool pending");
  assert(proposal.queue.length === 2, "dua alias valid diterima");
  assert(
    proposal.queue[0].child_alias === first.child_alias &&
      proposal.queue[0].priority_score === first.priority_score,
    "urutan dan skor mengikuti kanon server",
  );
  assert(
    JSON.stringify(proposal.queue[0].reasons) === JSON.stringify(first.reasons),
    "alasan mengikuti kanon server",
  );
  assert(!toolContent.includes("Karangan model"), "alasan model tidak dipakai");
  assert(
    proposal.rejected.some((r: any) => r.code === "DUPLICATE_ALIAS") &&
      proposal.rejected.some((r: any) => r.code === "UNKNOWN_ALIAS"),
    "duplikat dan alias karangan ditolak dengan catatan",
  );

  const steps = listToolCalls(llm.agentRunId);
  const proposeStep = steps.find(
    (s) => s.tool_name === "propose_home_visit_queue",
  );
  assert(!!proposeStep, "tool tercatat di jejak agen");
  const inputRedacted = JSON.parse(proposeStep.input_redacted);
  const outputSummary = JSON.parse(proposeStep.output_summary);
  assert(inputRedacted.period === PERIOD, "argumen periode tercatat ringkas");
  assert(
    typeof inputRedacted.child_aliases === "string" &&
      inputRedacted.child_aliases.includes(first.child_alias),
    "alias kanonis tercatat ringkas di jejak",
  );
  assert(
    outputSummary.accepted === 2 && outputSummary.rejected === 2,
    "ringkasan hasil tercatat",
  );
  const trace = describeToolCall(proposeStep.tool_name, outputSummary, {
    taskCount: 0,
    referralPending: 0,
  });
  assert(trace.title !== proposeStep.tool_name, "jejak punya label manusia");
  assert(!trace.description.includes("—"), "tidak ada long dash di jejak");

  const cycle = getCycle(llm.cycleId, posyanduId);
  assert(cycle?.status === "PENDING_MIDWIFE_APPROVAL", "siklus menunggu bidan");
  assert(cycle?.dispatched_at === null, "siklus belum didispatch");
  const llmTasks = listTasksForCycle(llm.cycleId);
  assert(
    llmTasks.length === fallbackTasks.length,
    "jumlah tugas sama dengan fallback",
  );
  assert(
    llmTasks.every(
      (t) =>
        t.status === "PENDING_MIDWIFE_APPROVAL" &&
        t.assigned_at === null &&
        t.started_at === null &&
        t.completed_at === null,
    ),
    "semua tugas menunggu persetujuan bidan, belum aktif di kader",
  );
  assert(listMessages(posyanduId).length === 0, "tidak ada pesan terkirim");
  assert(
    JSON.stringify(
      llmTasks.map((t) => ({
        child_id: t.child_id,
        assigned_kader_id: t.assigned_kader_id,
        priority_score: t.priority_score,
        reason_flags: t.reason_flags,
        status: t.status,
      })),
    ) ===
      JSON.stringify(
        fallbackTasks.map((t) => ({
          child_id: t.child_id,
          assigned_kader_id: t.assigned_kader_id,
          priority_score: t.priority_score,
          reason_flags: t.reason_flags,
          status: t.status,
        })),
      ),
    "antrean LLM identik dengan jalur fallback deterministik",
  );

  console.log("SCENARIO-OK");
}

await main();
