/**
 * Skenario integrasi visibilitas bidan lintas siklus (subprocess DB temp):
 * pindai ulang membuat siklus baru tanpa menduplikasi tugas aktif, tetapi
 * bidan tetap harus melihat tugas aktif siklus lama dan outcome-nya sampai
 * siklus ditutup. Mencetak SCENARIO-OK bila semua asersi lolos.
 */
import {
  SEED_POSYANDU_ID,
  resetAndSeed,
} from "@server/modules/demo/service/seedService";
import { importBundle } from "@server/modules/imports/service/importService";
import { DeterministicAgentOrchestrator } from "@server/modules/agent/service/agentService";
import { getWorkflowService } from "@server/modules/shared/service/workflowInstance";
import { listTasksForCycle } from "@server/modules/cycles/repository/cycles";
import {
  createRerunImportRun,
  getImportRun,
} from "@server/modules/imports/repository/imports";
import { listChildren } from "@server/modules/children/repository/children";
import {
  findUserById,
  findUserByRole,
} from "@server/modules/users/repository/users";
import {
  getEvaluation,
  getSummary,
} from "@server/modules/summary/service/summaryService";
import {
  withLiveEvaluation,
  withLiveTasks,
} from "@server/modules/cycles/service/evaluation/bidanWorkspace";
import { countTasks } from "@client/features/bidan/shared/selectors";
import { createApp } from "@server/app";

function assert(cond: boolean, label: string): void {
  if (!cond) throw new Error(`ASSERT GAGAL: ${label}`);
}

const CHILDREN_HEADER =
  "child_alias,child_name_synthetic,date_of_birth,sex,mother_name_synthetic,mother_phone,rt_rw,dasawisma,has_kia_book,birth_weight_kg,posyandu_status";
const MEAS_HEADER =
  "child_alias,period,measured_date,weight_kg,height_cm,source,status_marker_from_source";
const IMM_HEADER = "child_alias,antigen,dose_status,date_given,due_date,place";

const childRow = (alias: string) =>
  `${alias},Anak ${alias},2024-03-10,L,Ibu ${alias},628111000001,RT 01/RW 05,Melati 1,YA,3.10,ACTIVE`;
const measRow = (alias: string, period: string, date: string, kg: string) =>
  `${alias},${period},${date},${kg},82.5,POSYANDU,NORMAL`;

async function main(): Promise<void> {
  await resetAndSeed();
  const bidan = findUserByRole(SEED_POSYANDU_ID, "BIDAN");
  assert(!!bidan, "bidan seed ditemukan");
  const posyanduId = bidan!.posyandu_id;
  const workflow = getWorkflowService();
  const orchestrator = new DeterministicAgentOrchestrator();

  const aliases = ["BAL-9201", "BAL-9202", "BAL-9203"];
  const bundle = {
    posyanduId,
    uploadedBy: bidan!.id,
    period: "2026-12",
    files: {
      childrenCsv: [CHILDREN_HEADER, ...aliases.map((a) => childRow(a))].join(
        "\n",
      ),
      measurementsCsv: [
        MEAS_HEADER,
        ...aliases.flatMap((a) => [
          measRow(a, "2026-10", "2026-10-15", "9.10"),
          measRow(a, "2026-11", "2026-11-15", "9.30"),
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

  const byAlias = new Map(
    listChildren(posyanduId)
      .filter((c) => aliases.includes(c.child_alias))
      .map((c) => [c.child_alias, c]),
  );
  assert(byAlias.size === 3, "3 anak uji terdaftar");

  // ── Siklus 1: dua tugas dikirim ke kader, satu baru disetujui ─────────
  const run1 = await orchestrator.runScan({
    posyanduId,
    importRunId: imported.importRunId,
    period: "2026-12",
    triggeredByUserId: bidan!.id,
  });
  const tasks1 = listTasksForCycle(run1.cycleId);
  const task1Of = (alias: string) => {
    const t = tasks1.find((row) => row.child_id === byAlias.get(alias)?.id);
    assert(!!t, `tugas ${alias} dibuat pindaian 1`);
    return t!;
  };
  const taskA = task1Of("BAL-9201");
  const taskB = task1Of("BAL-9202");
  const taskC = task1Of("BAL-9203");

  await workflow.approveAndDispatch(bidan!, taskA.id);
  await workflow.approveAndDispatch(bidan!, taskB.id);
  workflow.approveTask(bidan!, taskC.id);

  const summaryBefore = withLiveTasks(getSummary(bidan!), posyanduId);
  assert(
    countTasks(summaryBefore.tasks).sent === 2,
    "sebelum pindai ulang, 2 tugas terkirim tampil",
  );

  // ── Pindai ulang: siklus 2 lahir, tugas aktif tidak diduplikasi ───────
  const sourceRun = getImportRun(imported.importRunId, posyanduId);
  assert(!!sourceRun, "import run awal ditemukan");
  const rerunImportId = createRerunImportRun({
    id: crypto.randomUUID(),
    posyanduId,
    uploadedBy: bidan!.id,
    period: "2026-12",
    source: sourceRun!,
    now: new Date().toISOString(),
  });
  const run2 = await orchestrator.runScan({
    posyanduId,
    importRunId: rerunImportId,
    period: "2026-12",
    triggeredByUserId: bidan!.id,
  });
  assert(run2.cycleId !== run1.cycleId, "siklus baru dibuat");

  const summaryAfter = withLiveTasks(getSummary(bidan!), posyanduId);
  assert(
    countTasks(summaryAfter.tasks).sent === 2,
    "setelah pindai ulang, tab Terkirim tetap 2 (bukan 0)",
  );
  const rowsA = summaryAfter.tasks.filter((t: any) => t.id === taskA.id);
  const rowsB = summaryAfter.tasks.filter((t: any) => t.id === taskB.id);
  assert(rowsA.length === 1, "tugas aktif A tampil tepat sekali");
  assert(rowsB.length === 1, "tugas aktif B tampil tepat sekali");
  assert(
    rowsA[0].from_previous_cycle === true &&
      rowsA[0].cycle_period_label === "2026-12",
    "baris lama ditandai + label periode siklus",
  );
  const rowsC = summaryAfter.tasks.filter(
    (t: any) => t.child_id === byAlias.get("BAL-9203")!.id,
  );
  assert(rowsC.length === 1, "tugas APPROVED tidak tampil ganda");
  assert(
    rowsC[0].cycle_id === run2.cycleId,
    "yang tampil untuk C adalah tugas siklus terbaru",
  );

  // ── Pindai ulang kedua: tugas aktif di siklus lebih lama tidak dobel ──
  const rerunImportId2 = createRerunImportRun({
    id: crypto.randomUUID(),
    posyanduId,
    uploadedBy: bidan!.id,
    period: "2026-12",
    source: sourceRun!,
    now: new Date().toISOString(),
  });
  const run3 = await orchestrator.runScan({
    posyanduId,
    importRunId: rerunImportId2,
    period: "2026-12",
    triggeredByUserId: bidan!.id,
  });
  assert(run3.cycleId !== run2.cycleId, "siklus 3 dibuat");
  assert(
    run3.carried?.skippedActive === 2,
    "dua tugas aktif dari siklus lebih lama tetap dilewati",
  );
  const tasks3 = listTasksForCycle(run3.cycleId);
  assert(
    !tasks3.some((t) => t.child_id === byAlias.get("BAL-9201")?.id) &&
      !tasks3.some((t) => t.child_id === byAlias.get("BAL-9202")?.id),
    "A & B tidak diduplikasi di siklus 3",
  );
  const summaryAfter2 = withLiveTasks(getSummary(bidan!), posyanduId);
  assert(
    summaryAfter2.tasks.filter((t: any) => t.id === taskA.id).length === 1 &&
      summaryAfter2.tasks.filter((t: any) => t.id === taskB.id).length === 1,
    "A & B tetap satu baris setelah dua pindai ulang",
  );

  // ── Kader menyelesaikan kunjungan di siklus lama ─────────────────────
  const kaderA = findUserById(taskA.assigned_kader_id);
  assert(!!kaderA, "kader penerima tugas A ditemukan");
  const recorded = workflow.recordOutcome(
    kaderA!,
    taskA.id,
    "VISITED_BRING_CHILD",
    "Ditimbang di posyandu",
    crypto.randomUUID(),
  );
  assert(
    recorded.status === "COMPLETED",
    "outcome A tersimpan sebagai COMPLETED",
  );

  const evalOpen = withLiveEvaluation(getEvaluation(bidan!), posyanduId);
  assert(
    evalOpen.task_outcomes.some((o: any) => o.task_id === taskA.id),
    "outcome siklus lama tampil di evaluasi sebelum siklus ditutup",
  );
  assert(evalOpen.outcomes.length > 0, "ringkasan outcome tidak kosong");

  // ── Jalur HTTP asli: /summary & /evaluation ikut membawa data lama ────
  const app = createApp();
  const login = await app.handle(
    new Request("http://localhost/api/auth/demo-login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ username: "bidan" }),
    }),
  );
  assert(login.status === 200, "demo-login bidan 200");
  const cookie = (login.headers.get("set-cookie") ?? "").split(";")[0];
  const summaryRes = await app.handle(
    new Request("http://localhost/api/summary", { headers: { cookie } }),
  );
  assert(summaryRes.status === 200, "GET /summary 200");
  const summaryBody: any = await summaryRes.json();
  assert(
    summaryBody.tasks.some((t: any) => t.id === taskB.id),
    "HTTP /summary memuat tugas aktif siklus lama",
  );
  const evalRes = await app.handle(
    new Request("http://localhost/api/evaluation", { headers: { cookie } }),
  );
  assert(evalRes.status === 200, "GET /evaluation 200");
  const evalBody: any = await evalRes.json();
  assert(
    evalBody.task_outcomes.some((o: any) => o.task_id === taskA.id),
    "HTTP /evaluation memuat outcome siklus lama",
  );

  // ── Tutup siklus 1: arsip evaluasi, tugas aktif tetap di antrean ──────
  workflow.closeCycle(bidan!, run1.cycleId);

  const evalClosed = withLiveEvaluation(getEvaluation(bidan!), posyanduId);
  assert(
    !evalClosed.task_outcomes.some((o: any) => o.task_id === taskA.id),
    "outcome siklus lama keluar dari evaluasi setelah siklus ditutup",
  );
  const summaryClosed = withLiveTasks(getSummary(bidan!), posyanduId);
  assert(
    summaryClosed.tasks.some((t: any) => t.id === taskB.id),
    "tugas aktif B tetap terlihat di antrean meski siklus lamanya ditutup",
  );

  console.log("SCENARIO-OK");
}

await main();
