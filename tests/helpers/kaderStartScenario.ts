/**
 * Regresi: replay antrean luring untuk `start` tidak boleh menjadi 409 saat
 * respons pertama hilang. Dijalankan sebagai subprocess dengan DB temp.
 */
import {
  SEED_POSYANDU_ID,
  resetAndSeed,
} from "@server/modules/demo/service/seedService";
import { getWorkflowService } from "@server/modules/shared/service/workflowInstance";
import { listTasksForCycle } from "@server/modules/cycles/repository/cycles";
import {
  findUserById,
  findUserByRole,
} from "@server/modules/users/repository/users";

function assert(cond: boolean, label: string): void {
  if (!cond) throw new Error(`ASSERT GAGAL: ${label}`);
}

async function main(): Promise<void> {
  const seeded = await resetAndSeed();
  const bidan = findUserByRole(SEED_POSYANDU_ID, "BIDAN");
  assert(!!bidan, "bidan seed ditemukan");

  const task = listTasksForCycle(seeded.cycleId).find(
    (t) => t.status === "PENDING_MIDWIFE_APPROVAL" && t.assigned_kader_id,
  );
  assert(!!task, "ada tugas pending dengan kader");
  const kader = findUserById(task!.assigned_kader_id as string);
  assert(!!kader, "kader pemilik tugas ditemukan");

  const workflow = getWorkflowService();
  await workflow.approveAndDispatch(bidan!, task!.id, kader!.id);

  // Dua start berurutan = replay antrean yang respons pertamanya hilang.
  workflow.startTask(kader!, task!.id);
  workflow.startTask(kader!, task!.id);

  const after = listTasksForCycle(seeded.cycleId).find(
    (t) => t.id === task!.id,
  );
  assert(after?.status === "IN_PROGRESS", "status tetap IN_PROGRESS");
  console.log("SCENARIO-OK");
}

await main();
