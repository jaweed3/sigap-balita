/**
 * Skenario integrasi P0 (UJI-01 carry-over pindaian + UJI-02 provenans edit
 * manual), dijalankan sebagai subprocess dengan DATABASE_PATH temp (lihat
 * tests/p0Scenario.test.ts). Mencetak SCENARIO-OK bila semua asersi lolos.
 */
import {
  SEED_POSYANDU_ID,
  resetAndSeed,
} from "@server/modules/demo/service/seedService";
import { importBundle } from "@server/modules/imports/service/importService";
import { DeterministicAgentOrchestrator } from "@server/modules/agent/service/agentService";
import { getWorkflowService } from "@server/modules/shared/service/workflowInstance";
import {
  listTasksForCycle,
  listKaderTasks,
} from "@server/modules/cycles/repository/cycles";
import {
  createRerunImportRun,
  getImportRun,
  listImportRows,
} from "@server/modules/imports/repository/imports";
import {
  listChildren,
  listImmunizationsByChild,
  updateChildMotherPhone,
  getChild,
} from "@server/modules/children/repository/children";
import {
  findUserByRole,
  listKaderAssignmentsWithLabel,
} from "@server/modules/users/repository/users";

function assert(cond: boolean, label: string): void {
  if (!cond) throw new Error(`ASSERT GAGAL: ${label}`);
}

const CHILDREN_HEADER =
  "child_alias,child_name_synthetic,date_of_birth,sex,mother_name_synthetic,mother_phone,rt_rw,dasawisma,has_kia_book,birth_weight_kg,posyandu_status";
const MEAS_HEADER =
  "child_alias,period,measured_date,weight_kg,height_cm,source,status_marker_from_source";
const IMM_HEADER = "child_alias,antigen,dose_status,date_given,due_date,place";

const childRow = (alias: string, phone: string) =>
  `${alias},Anak ${alias},2024-03-10,L,Ibu ${alias},${phone},RT 01/RW 05,Melati 1,YA,3.10,ACTIVE`;
const measRow = (alias: string, period: string, date: string, kg: string) =>
  `${alias},${period},${date},${kg},82.5,POSYANDU,NORMAL`;

async function main(): Promise<void> {
  await resetAndSeed();
  const bidan = findUserByRole(SEED_POSYANDU_ID, "BIDAN");
  assert(!!bidan, "bidan seed ditemukan");
  const posyanduId = bidan!.posyandu_id;
  const workflow = getWorkflowService();
  const orchestrator = new DeterministicAgentOrchestrator();

  const aliases = ["BAL-9101", "BAL-9102", "BAL-9103"];
  const bundle = {
    posyanduId,
    uploadedBy: bidan!.id,
    period: "2026-12",
    files: {
      childrenCsv: [
        CHILDREN_HEADER,
        ...aliases.map((a) => childRow(a, "628111000000")),
      ].join("\n"),
      measurementsCsv: [
        MEAS_HEADER,
        ...aliases.flatMap((a) => [
          measRow(a, "2026-10", "2026-10-15", "9.10"),
          measRow(a, "2026-11", "2026-11-15", "9.30"),
        ]),
      ].join("\n"),
      // File bilang DUE — bidan akan menandai GIVEN manual di bawah (UJI-02).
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

  // ── UJI-01: pindai → putusan bidan → pindai ulang ──────────────────────
  const run1 = await orchestrator.runScan({
    posyanduId,
    importRunId: imported.importRunId,
    period: "2026-12",
    triggeredByUserId: bidan!.id,
  });
  const tasks1 = listTasksForCycle(run1.cycleId);
  const taskOf = (alias: string) =>
    tasks1.find((t) => t.child_id === byAlias.get(alias)?.id);
  for (const a of aliases) assert(!!taskOf(a), `tugas ${a} dibuat pindaian 1`);

  const kaderAssignments = listKaderAssignmentsWithLabel(posyanduId);
  assert(kaderAssignments.length > 0, "penugasan kader seed ada");
  const kader1Id = taskOf("BAL-9101")!.assigned_kader_id as string;

  // Anak 1: setujui + kirim (ASSIGNED di tangan kader).
  const dispatched = await workflow.approveAndDispatch(
    bidan!,
    taskOf("BAL-9101")!.id,
  );
  assert(dispatched.dispatched === 1, "approve+dispatch anak 1");
  // Anak 2: setujui saja (APPROVED, belum dikirim).
  workflow.approveTask(bidan!, taskOf("BAL-9102")!.id);
  // Anak 3: tunda dengan alasan.
  workflow.postponeTask(bidan!, taskOf("BAL-9103")!.id, "Sedang di luar kota");

  // Pindai ulang lewat jalur route asli: satu siklus per impor, jadi run
  // baru mendapat import run turunan (createRerunImportRun).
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
  assert(!!run2.carried, "run2 membawa carry-over");
  assert(run2.carried!.approved === 1, "1 persetujuan dibawa");
  assert(run2.carried!.postponed === 1, "1 tundaan dibawa");
  assert(
    run2.carried!.skippedActive === 1,
    "1 tugas aktif dilewati (tidak dobel)",
  );

  const tasks2 = listTasksForCycle(run2.cycleId);
  const task2Of = (alias: string) =>
    tasks2.find((t) => t.child_id === byAlias.get(alias)?.id);
  assert(!task2Of("BAL-9101"), "anak 1 tidak diduplikasi di siklus baru");
  assert(
    task2Of("BAL-9102")?.status === "APPROVED",
    "anak 2 tetap APPROVED sesudah pindai ulang",
  );
  assert(
    task2Of("BAL-9103")?.status === "DRAFT" &&
      task2Of("BAL-9103")?.postponement_reason === "Sedang di luar kota",
    "anak 3 tetap DRAFT + alasan sesudah pindai ulang",
  );

  const kaderLatest = listKaderTasks(kader1Id, posyanduId, {
    scope: "latest",
  });
  assert(
    kaderLatest.some(
      (t) => t.id === taskOf("BAL-9101")!.id && t.status === "ASSIGNED",
    ),
    "tugas ASSIGNED siklus lama tetap di Hari Ini kader scope=latest",
  );

  // ── UJI-02: edit manual bidan tidak ditimpa impor ulang ───────────────
  const child2 = byAlias.get("BAL-9102")!;
  const imm2 = listImmunizationsByChild(child2.id).find(
    (i) => i.antigen === "BCG",
  );
  assert(!!imm2 && imm2.dose_status === "DUE", "BCG anak 2 dari file: DUE");
  workflow.updateImmunization(
    bidan!,
    child2.id,
    imm2!.id,
    "GIVEN",
    "2026-12-01",
  );
  updateChildMotherPhone(child2.id, "6281234567890");

  const reimported = await importBundle(bundle);
  assert(reimported.inserted, "impor ulang masuk");
  assert(
    reimported.conflicts >= 2,
    `konflik tercatat (imm+profil), dapat ${reimported.conflicts}`,
  );
  const immAfter = listImmunizationsByChild(child2.id).find(
    (i) => i.antigen === "BCG",
  );
  assert(
    immAfter?.dose_status === "GIVEN" && immAfter?.source === "MANUAL",
    "status vaksin manual GIVEN bertahan, tidak ditimpa file DUE",
  );
  assert(
    getChild(child2.id, posyanduId)?.mother_phone === "6281234567890",
    "nomor WA manual bertahan dari file",
  );
  const immRows = listImportRows(
    reimported.importRunId,
    "immunizations.csv",
    1,
    100,
  ).rows;
  assert(
    immRows.some((r) => r.error_code === "CONFLICT_MANUAL"),
    "baris imunisasi konflik tampil di verdict validasi",
  );

  console.log("SCENARIO-OK");
}

await main();
