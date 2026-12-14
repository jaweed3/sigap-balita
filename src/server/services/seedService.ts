import { readFileSync } from "node:fs";
import { join } from "node:path";
import { db, json, nowIso, uuid } from "../infrastructure/db";
import { insertPosyandu } from "../repositories/posyandus";
import { insertKaderAssignment, insertUser } from "../repositories/users";
import { importBundle } from "./importService";
import { createAgentOrchestrator } from "./llmAgentService";
import { audit } from "../repositories/audit";
import { logger } from "../infrastructure/logger";
import { resolveSeedPassword } from "./demoPassword";

export const SEED_POSYANDU_ID = "11111111-1111-4111-8111-111111111111";
export const SEED_BIDAN_ID = "22222222-2222-4222-8222-222222222222";
const KADER1_ID = "33333333-3333-4333-8333-333333333333";
const KADER2_ID = "44444444-4444-4444-8444-444444444444";
export const SEED_PERIOD = "2026-11";

function resetTables(): void {
  // FK dimatikan selama reset: urutan hapus di bawah sudah child→parent,
  // dan sesi login TIDAK ikut terhapus cascade dari users — ID user seed
  // deterministik, jadi sesi bidan/kader yang sedang login tetap berlaku
  // setelah reset demo (tidak terlempar ke layar login).
  db.exec("PRAGMA foreign_keys = OFF");
  try {
    for (const t of [
      "messages",
      "visit_outcomes",
      "referrals",
      "visit_tasks",
      "tool_calls",
      "scan_cycles",
      "agent_runs",
      "immunizations",
      "measurements",
      "import_row_errors",
      "import_runs",
      "children",
      "kader_assignments",
      "users",
      "audit_logs",
      "posyandus",
    ])
      db.exec(`DELETE FROM ${t}`);
  } finally {
    db.exec("PRAGMA foreign_keys = ON");
  }
}

/** Seed demo deterministik dari sample-data/*.csv (sintetis). */
export async function resetAndSeed() {
  resetTables();
  const now = nowIso();
  const root = join(import.meta.dir, "../../..");
  const read = (name: string) =>
    readFileSync(join(root, "sample-data", name), "utf8");

  insertPosyandu({
    id: SEED_POSYANDU_ID,
    name: "Posyandu Melati",
    village: "Sukamaju (sintetis)",
    puskesmas_name: "Puskesmas Sukamaju (sintetis)",
    scan_config: json({
      absent_months_trigger: 1,
      weekly_visit_capacity_per_kader: 6,
      posyandu_schedule:
        "Sabtu pertama tiap bulan pukul 08.00–11.00 di Posyandu Melati",
      weights: {
        absentCurrent: 20,
        absentStreak: 30,
        weightNotUp: 25,
        immunizationMissed: 25,
        ageUnder12: 10,
      },
    }),
    message_templates: json({
      REMINDER_PARENT:
        "Assalamu'alaikum Bu {mother}, saya {kader} dari Posyandu Melati. Bulan ini ananda belum tercatat ditimbang. Besok saya berkunjung sekitar jam 16.00, atau Ibu berkenan ke posyandu Sabtu pagi? Balas 1 untuk kunjungan, 2 untuk posyandu.",
    }),
    created_at: now,
    updated_at: now,
  });

  const seedPassword = resolveSeedPassword();
  if (seedPassword.generated) {
    // Satu-satunya momen kredensial produksi ini terlihat — operator wajib
    // login lalu menggantinya (Pengaturan → Ganti kata sandi) dan tidak
    // membiarkan baris log ini tersimpan sebagai "kata sandi akun".
    logger.warn(
      `[seed] NODE_ENV=production tanpa DEMO_PASSWORD: kata sandi awal akun demo (bidan/kader1/kader2) = ${seedPassword.password} — segera ganti lewat Pengaturan → Ganti kata sandi.`,
    );
  }
  const bidanHash = await Bun.password.hash(seedPassword.password);
  const kaderHash = await Bun.password.hash(seedPassword.password);
  insertUser({
    id: SEED_BIDAN_ID,
    posyandu_id: SEED_POSYANDU_ID,
    role: "BIDAN",
    display_name: "Bidan Penanggung Jawab",
    username: "bidan",
    password_hash: bidanHash,
    phone_pseudonym: null,
    created_at: now,
    updated_at: now,
  });
  insertUser({
    id: KADER1_ID,
    posyandu_id: SEED_POSYANDU_ID,
    role: "KADER",
    display_name: "Kader Sari (sintetis)",
    username: "kader1",
    password_hash: kaderHash,
    phone_pseudonym: "KADER-01",
    created_at: now,
    updated_at: now,
  });
  insertUser({
    id: KADER2_ID,
    posyandu_id: SEED_POSYANDU_ID,
    role: "KADER",
    display_name: "Kader Rina (sintetis)",
    username: "kader2",
    password_hash: kaderHash,
    phone_pseudonym: "KADER-02",
    created_at: now,
    updated_at: now,
  });
  insertKaderAssignment({
    id: uuid(),
    posyandu_id: SEED_POSYANDU_ID,
    kader_user_id: KADER1_ID,
    rt_rw: "RT 01/RW 05",
    dasawisma: "Melati 1",
    created_at: now,
  });
  insertKaderAssignment({
    id: uuid(),
    posyandu_id: SEED_POSYANDU_ID,
    kader_user_id: KADER2_ID,
    rt_rw: "RT 02/RW 05",
    dasawisma: "Melati 2",
    created_at: now,
  });

  const imported = await importBundle({
    posyanduId: SEED_POSYANDU_ID,
    uploadedBy: SEED_BIDAN_ID,
    period: SEED_PERIOD,
    files: {
      childrenCsv: read("children.csv"),
      measurementsCsv: read("measurements.csv"),
      immunizationsCsv: read("immunizations.csv"),
    },
    confirmImmediately: true,
  });
  audit({
    posyandu_id: SEED_POSYANDU_ID,
    actor_type: "SYSTEM",
    actor_id: SEED_BIDAN_ID,
    entity_type: "import_run",
    entity_id: imported.importRunId,
    action: "IMPORT_CONFIRMED",
    payload: {
      period: SEED_PERIOD,
      accepted: imported.accepted,
      rejected: imported.rejected,
    },
  });

  const agent = createAgentOrchestrator();
  const result = await agent.runScan({
    posyanduId: SEED_POSYANDU_ID,
    importRunId: imported.importRunId,
    period: SEED_PERIOD,
    triggeredByUserId: SEED_BIDAN_ID,
  });

  return {
    cycleId: result.cycleId,
    agentRunId: result.agentRunId,
    flags: result.flags.length,
    summary: result.summary,
    importRunId: imported.importRunId,
  };
}
