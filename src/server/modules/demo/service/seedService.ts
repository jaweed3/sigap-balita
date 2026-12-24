import { readFileSync } from "node:fs";
import { join } from "node:path";
import { db, json, nowIso, uuid } from "@server/infrastructure/db";
import { hashSessionToken } from "@server/infrastructure/session";
import {
  findPosyanduByKind,
  insertPosyandu,
} from "@server/modules/shared/repository/posyandus";
import {
  insertKaderAssignment,
  insertUser,
} from "@server/modules/users/repository/users";
import { importBundle } from "@server/modules/imports/service/importService";
import { createAgentOrchestrator } from "@server/modules/agent/service/llmAgentService";
import { audit } from "@server/modules/shared/repository/audit";
import { randomUUID } from "node:crypto";

export const SEED_POSYANDU_ID = "11111111-1111-4111-8111-111111111111";
export const SEED_BIDAN_ID = "22222222-2222-4222-8222-222222222222";
const KADER1_ID = "33333333-3333-4333-8333-333333333333";
const KADER2_ID = "44444444-4444-4444-8444-444444444444";
export const SEED_PERIOD = "2026-11";
/** ID workspace demo (alias nama baru; ID fisik tetap agar sesi/test lama stabil). */
export const DEMO_POSYANDU_ID = SEED_POSYANDU_ID;
export const DEMO_BIDAN_ID = SEED_BIDAN_ID;

/** Konfigurasi pindaian bawaan posyandu baru (demo & bootstrap asli berbagi). */
export function defaultScanConfigJson(posyanduName: string): string {
  return json({
    absent_months_trigger: 1,
    weekly_visit_capacity_per_kader: 6,
    posyandu_schedule: `Sabtu pertama tiap bulan pukul 08.00–11.00 di ${posyanduName}`,
    weights: {
      absentCurrent: 20,
      absentStreak: 30,
      weightNotUp: 25,
      immunizationMissed: 25,
      ageUnder12: 10,
    },
  });
}

/** Template WA bawaan posyandu baru (demo & bootstrap asli berbagi). */
export function defaultTemplatesJson(posyanduName: string): string {
  return json({
    REMINDER_PARENT: `Assalamu'alaikum Bu {mother}, saya {kader} dari ${posyanduName}. Bulan ini ananda belum tercatat ditimbang. Besok saya berkunjung sekitar jam 16.00, atau Ibu berkenan ke posyandu Sabtu pagi? Balas 1 untuk kunjungan, 2 untuk posyandu.`,
  });
}

/**
 * Hapus HANYA workspace demo. Workspace asli (kind='real') tidak pernah
 * tersentuh reset demo — inilah pemisahan yang membuat demo aman hidup
 * di instance yang sama dengan data asli. Sesi milik akun demo ikut
 * dihapus supaya tidak ada sesi lama yang selamat melewati reset.
 *
 * Pengecualian: sesi yang sedang dipakai untuk memicu reset (diberikan
 * sebagai `exceptTokenHash`). Tanpa pengecualian itu, pemanggil langsung
 * kehilangan login setelah reset sukses dan UI tetap menampilkan angka
 * lama sampai halaman dimuat ulang.
 */
function resetDemoWorkspace(exceptTokenHash?: string | null): void {
  db.exec("PRAGMA foreign_keys = OFF");
  try {
    if (exceptTokenHash) {
      db.query(
        `DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE posyandu_id = ?) AND token_hash != ?`,
      ).run(DEMO_POSYANDU_ID, exceptTokenHash);
    } else {
      db.query(
        `DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE posyandu_id = ?)`,
      ).run(DEMO_POSYANDU_ID);
    }
    db.query(
      `DELETE FROM import_rows WHERE import_run_id IN (SELECT id FROM import_runs WHERE posyandu_id = ?)`,
    ).run(DEMO_POSYANDU_ID);
    // tool_calls tidak punya posyandu_id — scope lewat agent_runs pemiliknya.
    db.query(
      `DELETE FROM tool_calls WHERE agent_run_id IN (SELECT id FROM agent_runs WHERE posyandu_id = ?)`,
    ).run(DEMO_POSYANDU_ID);
    db.query(
      `DELETE FROM import_row_errors WHERE import_run_id IN (SELECT id FROM import_runs WHERE posyandu_id = ?)`,
    ).run(DEMO_POSYANDU_ID);
    for (const t of [
      "messages",
      "wa_inbound",
      "wa_conversations",
      "visit_outcomes",
      "referrals",
      "visit_tasks",
      "scan_cycles",
      "agent_runs",
      "immunizations",
      "measurements",
      "import_runs",
      "children",
      "kader_assignments",
      "users",
      "audit_logs",
    ])
      db.query(`DELETE FROM ${t} WHERE posyandu_id = ?`).run(DEMO_POSYANDU_ID);
    db.query(`DELETE FROM posyandus WHERE id = ?`).run(DEMO_POSYANDU_ID);
  } finally {
    db.exec("PRAGMA foreign_keys = ON");
  }
}

/** Seed demo deterministik dari sample-data/*.csv (sintetis). Hanya workspace demo yang di-reset/dibuat ulang. */
/**
 * Seed ulang workspace demo. `keepSessionToken` (token sesi pemanggil) dipakai
 * route reset demo agar sesi yang memicu reset tetap hidup.
 */
export async function resetAndSeed(opts?: {
  keepSessionToken?: string | null;
}) {
  resetDemoWorkspace(
    opts?.keepSessionToken ? hashSessionToken(opts.keepSessionToken) : null,
  );
  const now = nowIso();
  const root = join(import.meta.dir, "../../../../..");
  const read = (name: string) =>
    readFileSync(join(root, "sample-data", name), "utf8");

  insertPosyandu({
    id: SEED_POSYANDU_ID,
    kind: "demo",
    name: "Posyandu Melati",
    village: "Sukamaju (sintetis)",
    puskesmas_name: "Puskesmas Sukamaju (sintetis)",
    scan_config: defaultScanConfigJson("Posyandu Melati"),
    message_templates: defaultTemplatesJson("Posyandu Melati"),
    created_at: now,
    updated_at: now,
  });

  // Hash sandi akun demo adalah bahan acak sekali pakai per seed — tidak
  // pernah dipakai untuk masuk (demo-login tanpa sandi; login production
  // menolak akun demo), tidak dibaca dari env, dan tidak pernah di-log.
  // Akun demo juga tidak ber-flag must_change_password: flag itu akan
  // mengunci sesi demo di requireUser.
  const demoPasswordHash = async () => Bun.password.hash(randomUUID());
  insertUser({
    id: SEED_BIDAN_ID,
    posyandu_id: SEED_POSYANDU_ID,
    role: "BIDAN",
    display_name: "Bidan Penanggung Jawab",
    username: "bidan",
    password_hash: await demoPasswordHash(),
    phone_pseudonym: null,
    created_at: now,
    updated_at: now,
    isDemo: true,
  });
  insertUser({
    id: KADER1_ID,
    posyandu_id: SEED_POSYANDU_ID,
    role: "KADER",
    display_name: "Kader Sari",
    username: "kader1",
    password_hash: await demoPasswordHash(),
    phone_pseudonym: "KADER-01",
    created_at: now,
    updated_at: now,
    isDemo: true,
  });
  insertUser({
    id: KADER2_ID,
    posyandu_id: SEED_POSYANDU_ID,
    role: "KADER",
    display_name: "Kader Rina",
    username: "kader2",
    password_hash: await demoPasswordHash(),
    phone_pseudonym: "KADER-02",
    created_at: now,
    updated_at: now,
    isDemo: true,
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

  const children = (
    db
      .query("SELECT COUNT(*) AS n FROM children WHERE posyandu_id = ?")
      .get(DEMO_POSYANDU_ID) as { n: number }
  ).n;
  return {
    children,
    cycleId: result.cycleId,
    agentRunId: result.agentRunId,
    flags: result.flags.length,
    summary: result.summary,
    importRunId: imported.importRunId,
  };
}

/** Buat workspace demo bila belum ada (boot pertama). Mengembalikan true bila baru dibuat. */
export async function ensureDemoSeeded(): Promise<boolean> {
  if (findPosyanduByKind("demo")) return false;
  await resetAndSeed();
  return true;
}
