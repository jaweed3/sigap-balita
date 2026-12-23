import { db } from "../../src/server/infrastructure/db";
import {
  DEMO_POSYANDU_ID,
  resetAndSeed,
} from "../../src/server/services/seedService";

function childCount(): number {
  return (
    db
      .query("SELECT COUNT(*) AS n FROM children WHERE posyandu_id = ?")
      .get(DEMO_POSYANDU_ID) as { n: number }
  ).n;
}

function assertEq(actual: number, expected: number, label: string) {
  if (actual !== expected)
    throw new Error(`${label}: diharapkan ${expected}, dapat ${actual}`);
}

// Seed awal: angka kanonis sample-data = 48 anak.
const first = await resetAndSeed();
assertEq(first.children, 48, "seed awal (return)");
assertEq(childCount(), 48, "seed awal (DB)");

// Simulasikan drift demo live (UNIDA-501): satu anak ekstra hasil impor/uji.
db.query(
  `INSERT INTO children (id, posyandu_id, child_alias, child_name, date_of_birth, sex, rt_rw)
   VALUES ('drift-501', ?, 'BAL-DRIFT', 'Drift', '2025-01-01', 'P', 'RT 01/RW 05')`,
).run(DEMO_POSYANDU_ID);
assertEq(childCount(), 49, "sesudah drift");

// Reset harus deterministik: drift hilang, kembali 48. Idempoten: reset
// kedua tanpa drift menghasilkan angka yang sama.
const second = await resetAndSeed();
assertEq(second.children, 48, "reset sesudah drift (return)");
assertEq(childCount(), 48, "reset sesudah drift (DB)");
const third = await resetAndSeed();
assertEq(third.children, 48, "reset idempoten (return)");
assertEq(childCount(), 48, "reset idempoten (DB)");

console.log("SCENARIO-OK seed-reset 48 deterministik idempoten");
