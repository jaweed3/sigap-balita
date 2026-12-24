/**
 * Skenario integrasi impor+perbaikan baris, dijalankan sebagai subprocess
 * terpisah dengan DATABASE_PATH temp (lihat tests/importFix.test.ts) supaya
 * tidak menyentuh DB demo. Mencetak SCENARIO-OK bila semua asersi lolos.
 */
import {
  SEED_POSYANDU_ID,
  resetAndSeed,
} from "@server/modules/demo/service/seedService";
import { importBundle } from "@server/modules/imports/service/importService";
import {
  exportRejectedRowsCsv,
  fixImportRow,
  getImportRows,
} from "@server/modules/imports/service/importApiService";
import { listImportRows } from "@server/modules/imports/repository/imports";
import { listChildren } from "@server/modules/children/repository/children";
import { findUserByRole } from "@server/modules/users/repository/users";

function assert(cond: boolean, label: string): void {
  if (!cond) throw new Error(`ASSERT GAGAL: ${label}`);
}

const childRow = (alias: string, dob = "2024-03-10") =>
  `${alias},Anak ${alias},${dob},L,Ibu ${alias},RT 01/RW 05,Melati 1,YA,3.10,ACTIVE`;
const measRow = (alias: string) =>
  `${alias},2026-10,2026-10-15,9.10,82.5,POSYANDU,NORMAL`;
const immRow = (alias: string) =>
  `${alias},BCG,GIVEN,2026-10-05,2026-10-01,POSYANDU`;

const CHILDREN_HEADER =
  "child_alias,child_name_synthetic,date_of_birth,sex,mother_name_synthetic,rt_rw,dasawisma,has_kia_book,birth_weight_kg,posyandu_status";
const MEAS_HEADER =
  "child_alias,period,measured_date,weight_kg,height_cm,source,status_marker_from_source";
const IMM_HEADER = "child_alias,antigen,dose_status,date_given,due_date,place";

async function main(): Promise<void> {
  await resetAndSeed();
  const actor = findUserByRole(SEED_POSYANDU_ID, "BIDAN");
  assert(!!actor, "bidan seed ditemukan");
  const posyanduId = actor!.posyandu_id;
  const childrenBefore = listChildren(posyanduId).length;
  const hasAlias = (alias: string) =>
    listChildren(posyanduId).some((c) => c.child_alias === alias);

  // 1) Impor bagus pertama.
  const bagusChildren = [
    CHILDREN_HEADER,
    childRow("BAL-9901"),
    childRow("BAL-9902"),
  ].join("\n");
  const bagusMeas = [
    MEAS_HEADER,
    measRow("BAL-9901"),
    measRow("BAL-9902"),
  ].join("\n");
  const bagusImm = [IMM_HEADER, immRow("BAL-9901"), immRow("BAL-9902")].join(
    "\n",
  );
  const first = await importBundle({
    posyanduId,
    uploadedBy: actor!.id,
    period: "2026-12",
    files: {
      childrenCsv: bagusChildren,
      measurementsCsv: bagusMeas,
      immunizationsCsv: bagusImm,
    },
  });
  assert(first.inserted && first.accepted === 6, "impor pertama masuk");
  assert(
    listChildren(posyanduId).length === childrenBefore + 2,
    "2 anak baru terdaftar",
  );

  // 2) Impor ulang file identik: tidak ada yang ditolak, tidak ada duplikat data.
  const again = await importBundle({
    posyanduId,
    uploadedBy: actor!.id,
    period: "2026-12",
    files: {
      childrenCsv: bagusChildren,
      measurementsCsv: bagusMeas,
      immunizationsCsv: bagusImm,
    },
  });
  assert(again.rejected === 0, "impor ulang identik: rejected 0");
  assert(again.unchanged === 6, "impor ulang identik: semua UNCHANGED");
  assert(
    listChildren(posyanduId).length === childrenBefore + 2,
    "impor ulang tidak menggandakan anak",
  );

  // 3) Campur: 1 anak tanggal mustahil di antara banyak baris sehat.
  const campurChildren = [
    CHILDREN_HEADER,
    childRow("BAL-9911"),
    childRow("BAL-9912", "2025-02-31"),
    childRow("BAL-9913"),
    childRow("BAL-9914"),
    childRow("BAL-9915"),
    childRow("BAL-9916"),
    childRow("BAL-9917"),
    childRow("BAL-9918"),
    childRow("BAL-9919"),
    childRow("BAL-9920"),
  ].join("\n");
  const campurMeas = [
    MEAS_HEADER,
    ...[
      "BAL-9911",
      "BAL-9913",
      "BAL-9914",
      "BAL-9915",
      "BAL-9916",
      "BAL-9917",
      "BAL-9918",
      "BAL-9919",
      "BAL-9920",
    ].map(measRow),
  ].join("\n");
  const campurImm = [
    IMM_HEADER,
    ...["BAL-9911", "BAL-9913", "BAL-9914", "BAL-9915", "BAL-9916"].map(immRow),
  ].join("\n");
  const campur = await importBundle({
    posyanduId,
    uploadedBy: actor!.id,
    period: "2026-12",
    files: {
      childrenCsv: campurChildren,
      measurementsCsv: campurMeas,
      immunizationsCsv: campurImm,
    },
  });
  assert(
    campur.inserted && campur.rejected === 1,
    "campur: 1 ditolak, sisanya masuk",
  );
  assert(!hasAlias("BAL-9912"), "anak bertanggal mustahil belum terdaftar");

  // 3b) Filter verdict di layanan baris: pagination & total mengikuti filter.
  const onlyRejected = getImportRows(
    actor!,
    campur.importRunId,
    "children.csv",
    1,
    25,
    "REJECTED",
  );
  assert(
    onlyRejected.total === 1 && onlyRejected.rows.length === 1,
    "filter REJECTED: total & baris hanya yang ditolak",
  );
  assert(
    onlyRejected.rows[0]?.verdict === "REJECTED",
    "filter REJECTED: verdict baris sesuai",
  );
  const allRows = getImportRows(
    actor!,
    campur.importRunId,
    "children.csv",
    1,
    25,
  );
  assert(
    allRows.total === 10 && allRows.rows.length === 10,
    "tanpa filter: semua baris tetap dikembalikan",
  );

  // 4) Unduh CSV koreksi memuat baris yang ditolak.
  const rejectedCsv = exportRejectedRowsCsv(
    actor!,
    campur.importRunId,
    "children.csv",
  );
  assert(rejectedCsv.includes("BAL-9912"), "csv koreksi memuat BAL-9912");

  // 5) Perbaiki barisnya lewat layanan fix: tanggal diperbaiki → diterima & terdaftar.
  const rows = listImportRows(campur.importRunId, "children.csv", 1, 100).rows;
  const badRow = rows.find((r) => r.verdict === "REJECTED");
  assert(!!badRow, "baris ditolak campur ditemukan");
  const fixedDetail = fixImportRow(actor!, campur.importRunId, badRow!.id, {
    ...(JSON.parse(badRow!.payload) as Record<string, string>),
    date_of_birth: "2025-02-28",
  });
  assert(fixedDetail.importRun.rejected_count === 0, "sesudah fix: rejected 0");
  assert(hasAlias("BAL-9912"), "anak hasil perbaikan terdaftar");

  // 6) Impor terblokir (75% anak rusak) → tidak ada yang masuk data.
  const rusakChildren = [
    CHILDREN_HEADER,
    childRow("BAL-9931", "2025-13-40"),
    childRow("BAL-9932", "2025-13-40"),
    childRow("BAL-9933", "2025-13-40"),
    childRow("BAL-9934"),
  ].join("\n");
  const rusakMeas = [MEAS_HEADER, measRow("BAL-9934")].join("\n");
  const rusakImm = [IMM_HEADER, immRow("BAL-9934")].join("\n");
  const rusak = await importBundle({
    posyanduId,
    uploadedBy: actor!.id,
    period: "2026-12",
    files: {
      childrenCsv: rusakChildren,
      measurementsCsv: rusakMeas,
      immunizationsCsv: rusakImm,
    },
  });
  assert(rusak.validation.blocked && !rusak.inserted, "rusak terblokir utuh");
  assert(!hasAlias("BAL-9934"), "impor terblokir tidak memasukkan anak sehat");

  // 7) Perbaiki ketiga anak rusak satu per satu; sesudah terakhir, ambang lolos
  //    dan seluruh baris diterima (termasuk yang sehat) masuk data.
  const rusakRows = listImportRows(
    rusak.importRunId,
    "children.csv",
    1,
    100,
  ).rows;
  for (const bad of rusakRows.filter((r) => r.verdict === "REJECTED")) {
    fixImportRow(actor!, rusak.importRunId, bad.id, {
      ...(JSON.parse(bad.payload) as Record<string, string>),
      date_of_birth: "2024-03-10",
    });
    // Di tengah jalan impor boleh masih terblokir; assertion di bawah
    // memeriksa keadaan akhir sesudah perbaikan terakhir.
  }
  assert(hasAlias("BAL-9931"), "anak perbaikan 1 terdaftar (unblock)");
  assert(hasAlias("BAL-9932"), "anak perbaikan 2 terdaftar (unblock)");
  assert(hasAlias("BAL-9933"), "anak perbaikan 3 terdaftar (unblock)");
  assert(hasAlias("BAL-9934"), "anak sehat ikut masuk setelah unblock");

  console.log("SCENARIO-OK");
}

await main();
