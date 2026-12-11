import Papa from "papaparse";
import { nowIso, uuid } from "../infrastructure/db";
import {
  insertImportRow,
  insertImportRowError,
  insertImportRun,
  markImportConfirmed,
  updateImportRunResult,
} from "../repositories/imports";
import {
  insertChild,
  insertImmunization,
  insertMeasurement,
  listChildren,
  listImmunizations,
  listMeasurements,
  type ChildRecord,
  type ImmunizationRecord,
  type MeasurementRecord,
} from "../repositories/children";
import { normalizePhone } from "../domain/phone";
import {
  evaluateImportThreshold,
  validateChildImportRow,
  validateImmunizationImportRow,
  validateMeasurementImportRow,
  type ImportThresholdResult,
} from "../domain/importValidation";

export interface ImportBundleInput {
  posyanduId: string;
  uploadedBy: string;
  period: string;
  files: {
    childrenCsv: string;
    measurementsCsv: string;
    immunizationsCsv: string;
  };
  confirmImmediately?: boolean;
}

export interface ImportFileStat {
  accepted: number;
  rejected: number;
}

export interface ImportBundleResult {
  importRunId: string;
  childIdByAlias: Map<string, string>;
  accepted: number;
  rejected: number;
  /** Hasil threshold penolakan utuh — bila blocked, tidak ada satu pun baris yang dimasukkan ke data. */
  validation: ImportThresholdResult;
  inserted: boolean;
  /** Laporan diterima/ditolak per file untuk ditampilkan bidan. */
  files: {
    children: ImportFileStat;
    measurements: ImportFileStat;
    immunizations: ImportFileStat;
  };
}

function parse<T extends Record<string, string>>(text: string): T[] {
  return Papa.parse<T>(text, { header: true, skipEmptyLines: true }).data;
}

/**
 * Mengimpor satu bundle tidy-CSV (format mengikuti register Format 2 /
 * kohort / e-PPGBM / ASIK). Dua tahap: semua baris divalidasi dulu
 * (verdict diterima/ditolak per baris), baru baris yang lolos format
 * dimasukkan ke data — baris gagal format TIDAK PERNAH masuk tabel
 * anak/timbang/imunisasi. Bila proporsi yang ditolak melewati ambang
 * (domain/importValidation), seluruh impor ditolak: tidak ada satu pun
 * baris yang dimasukkan, bidan disuruh merevisi file di sumbernya.
 *
 * Idempoten per periode: alias anak / baris timbang / baris imunisasi
 * yang sudah ada dicatat sebagai baris ditolak (DUPLICATE_*) dengan
 * alasan jelas — impor ulang file yang sama tidak menggandakan data,
 * dan baris turunan (timbang/imunisasi) tetap tertaut ke anak lama.
 */
export async function importBundle(
  input: ImportBundleInput,
): Promise<ImportBundleResult> {
  const now = nowIso();
  const todayIso = now.slice(0, 10);
  const importRunId = uuid();
  const errors: {
    file: string;
    row: number;
    payload: Record<string, string>;
    code: string;
    message: string;
  }[] = [];
  const childIdByAlias = new Map<string, string>();
  const files = {
    children: { accepted: 0, rejected: 0 } satisfies ImportFileStat,
    measurements: { accepted: 0, rejected: 0 } satisfies ImportFileStat,
    immunizations: { accepted: 0, rejected: 0 } satisfies ImportFileStat,
  };

  insertImportRun({
    id: importRunId,
    posyandu_id: input.posyanduId,
    uploaded_by: input.uploadedBy,
    period_label: input.period,
    status: "VALIDATING",
    files_meta: [
      { file: "children.csv" },
      { file: "measurements.csv" },
      { file: "immunizations.csv" },
    ],
    accepted_count: 0,
    rejected_count: 0,
    confirmed_by: null,
    confirmed_at: null,
    created_at: now,
    updated_at: now,
  });

  // Verdict semua baris (diterima & ditolak) untuk halaman Validasi Impor.
  const verdictRows: {
    file: string;
    row: number;
    payload: Record<string, string>;
    verdict: "ACCEPTED" | "REJECTED";
    code: string | null;
    message: string | null;
  }[] = [];
  const accept = (
    fileName: string,
    row: number,
    payload: Record<string, string>,
  ) =>
    verdictRows.push({
      file: fileName,
      row,
      payload,
      verdict: "ACCEPTED",
      code: null,
      message: null,
    });

  const fail = (
    file: "children" | "measurements" | "immunizations",
    fileName: string,
    row: number,
    payload: Record<string, string>,
    code: string,
    message: string,
  ) => {
    files[file].rejected++;
    errors.push({ file: fileName, row, payload, code, message });
    verdictRows.push({
      file: fileName,
      row,
      payload,
      verdict: "REJECTED",
      code,
      message,
    });
  };

  // Anak/timbang/imunisasi yang sudah ada (impor periode sebelumnya):
  // kunci uniknya dipakai menolak baris duplikat tanpa menggandakan data.
  const existingChildIdByAlias = new Map<string, string>();
  for (const c of listChildren(input.posyanduId)) {
    existingChildIdByAlias.set(c.child_alias.trim(), c.id);
  }
  const measurementKeys = new Set(
    listMeasurements(input.posyanduId).map(
      (m) => `${m.child_id}|${m.measured_date}|${m.source}`,
    ),
  );
  const immunizationKeys = new Set(
    listImmunizations(input.posyanduId).map(
      (i) => `${i.child_id}|${i.antigen}|${i.due_date ?? ""}`,
    ),
  );

  // Draf baris yang lolos format — baru dieksekusi SETELAH threshold lolos.
  const childDrafts: ChildRecord[] = [];
  const measurementDrafts: MeasurementRecord[] = [];
  const immunizationDrafts: ImmunizationRecord[] = [];

  const children = parse<Record<string, string>>(input.files.childrenCsv);
  const seenChildAliases = new Set<string>();
  children.forEach((c, i) => {
    const rowNo = i + 2;
    const issue = validateChildImportRow(c, todayIso);
    if (issue) {
      fail("children", "children.csv", rowNo, c, issue.code, issue.message);
      return;
    }
    const alias = c.child_alias.trim();
    if (seenChildAliases.has(alias)) {
      fail(
        "children",
        "children.csv",
        rowNo,
        c,
        "DUPLICATE_CHILD",
        `Alias ${alias} muncul lebih dari sekali dalam file — baris ini dilewati`,
      );
      return;
    }
    seenChildAliases.add(alias);
    const existingId = existingChildIdByAlias.get(alias);
    if (existingId) {
      childIdByAlias.set(alias, existingId);
      fail(
        "children",
        "children.csv",
        rowNo,
        c,
        "DUPLICATE_CHILD",
        `Alias ${alias} sudah terdaftar dari impor sebelumnya — data lama dipakai apa adanya, tidak digandakan`,
      );
      return;
    }
    const id = uuid();
    childIdByAlias.set(alias, id);
    childDrafts.push({
      id,
      posyandu_id: input.posyanduId,
      child_alias: alias,
      child_name: c.child_name_synthetic || c.child_name || alias,
      date_of_birth: c.date_of_birth.trim(),
      sex: c.sex.trim(),
      mother_name: c.mother_name_synthetic || c.mother_name || null,
      mother_phone: normalizePhone(
        c.mother_phone_synthetic || c.mother_phone || c.phone || null,
      ),
      pending_register_json: null,
      pending_register_at: null,
      rt_rw: c.rt_rw || c.dusunt_rt || "RT ?",
      dasawisma: c.dasawisma || null,
      has_kia_book:
        c.has_kia_book === "YA" || c.has_kia_book === "true" ? 1 : 0,
      birth_weight_kg: c.birth_weight_kg ? Number(c.birth_weight_kg) : null,
      status: c.posyandu_status || "ACTIVE",
      created_at: now,
      updated_at: now,
    });
    files.children.accepted++;
    accept("children.csv", rowNo, c);
  });

  parse<Record<string, string>>(input.files.measurementsCsv).forEach((m, i) => {
    const rowNo = i + 2;
    const issue = validateMeasurementImportRow(m);
    if (issue) {
      fail(
        "measurements",
        "measurements.csv",
        rowNo,
        m,
        issue.code,
        issue.message,
      );
      return;
    }
    const alias = (m.child_alias ?? "").trim();
    const childId = childIdByAlias.get(alias);
    if (!childId) {
      fail(
        "measurements",
        "measurements.csv",
        rowNo,
        m,
        "UNKNOWN_CHILD",
        `Alias anak tidak dikenal: ${m.child_alias}`,
      );
      return;
    }
    const source = m.source || "POSYANDU";
    const measuredDate = m.measured_date.trim();
    const key = `${childId}|${measuredDate}|${source}`;
    if (measurementKeys.has(key)) {
      fail(
        "measurements",
        "measurements.csv",
        rowNo,
        m,
        "DUPLICATE_MEASUREMENT",
        `Penimbangan ${alias} tanggal ${measuredDate} sudah tercatat — baris ini dilewati agar tidak ganda`,
      );
      return;
    }
    measurementKeys.add(key);
    measurementDrafts.push({
      id: uuid(),
      posyandu_id: input.posyanduId,
      child_id: childId,
      import_run_id: importRunId,
      measured_date: measuredDate,
      period_label: m.period?.trim() || measuredDate.slice(0, 7),
      weight_kg: Number(m.weight_kg),
      height_cm: m.height_cm ? Number(m.height_cm) : null,
      source,
      status_marker_from_source: m.status_marker_from_source || null,
      created_at: now,
    });
    files.measurements.accepted++;
    accept("measurements.csv", rowNo, m);
  });

  parse<Record<string, string>>(input.files.immunizationsCsv).forEach(
    (im, i) => {
      const rowNo = i + 2;
      const issue = validateImmunizationImportRow(im);
      if (issue) {
        fail(
          "immunizations",
          "immunizations.csv",
          rowNo,
          im,
          issue.code,
          issue.message,
        );
        return;
      }
      const alias = (im.child_alias ?? "").trim();
      const childId = childIdByAlias.get(alias);
      if (!childId) {
        fail(
          "immunizations",
          "immunizations.csv",
          rowNo,
          im,
          "UNKNOWN_CHILD",
          `Alias anak tidak dikenal: ${im.child_alias}`,
        );
        return;
      }
      const antigen = im.antigen.trim();
      const dueDate = im.due_date?.trim() || null;
      const key = `${childId}|${antigen}|${dueDate ?? ""}`;
      if (immunizationKeys.has(key)) {
        fail(
          "immunizations",
          "immunizations.csv",
          rowNo,
          im,
          "DUPLICATE_IMMUNIZATION",
          `Imunisasi ${antigen} untuk ${alias} dengan jadwal yang sama sudah tercatat — baris ini dilewati`,
        );
        return;
      }
      immunizationKeys.add(key);
      immunizationDrafts.push({
        id: uuid(),
        posyandu_id: input.posyanduId,
        child_id: childId,
        import_run_id: importRunId,
        antigen,
        dose_status: im.dose_status,
        date_given: im.date_given?.trim() || null,
        due_date: dueDate,
        place: im.place || null,
        created_at: now,
      });
      files.immunizations.accepted++;
      accept("immunizations.csv", rowNo, im);
    },
  );

  const filesMeta = [
    { file: "children.csv", ...files.children },
    { file: "measurements.csv", ...files.measurements },
    { file: "immunizations.csv", ...files.immunizations },
  ];
  const validation = evaluateImportThreshold(filesMeta);
  // Gerbang threshold: hanya bila lolos ambang baris yang lolos format
  // dimasukkan ke data. Impor yang ditolak utuh tidak menyisakan data apa pun.
  const inserted = !validation.blocked;
  if (inserted) {
    for (const d of childDrafts) insertChild(d);
    for (const d of measurementDrafts) insertMeasurement(d);
    for (const d of immunizationDrafts) insertImmunization(d);
  }

  for (const r of verdictRows) {
    insertImportRow({
      id: uuid(),
      import_run_id: importRunId,
      source_file: r.file,
      row_number: r.row,
      payload: r.payload,
      verdict: r.verdict,
      error_code: r.code,
      error_message: r.message,
      created_at: now,
    });
  }

  for (const e of errors) {
    insertImportRowError({
      id: uuid(),
      import_run_id: importRunId,
      source_file: e.file,
      row_number: e.row,
      raw_payload: e.payload,
      error_code: e.code,
      error_message: e.message,
      created_at: now,
    });
  }

  const accepted =
    files.children.accepted +
    files.measurements.accepted +
    files.immunizations.accepted;
  const rejected = errors.length;
  // Tanpa konfirmasi langsung, bidan wajib menekan "konfirmasi impor"
  // sebelum snapshot dipakai agen — dengan baris ditolak statusnya
  // NEEDS_ATTENTION agar laporan error dibaca dulu. Impor yang melewati
  // threshold juga NEEDS_ATTENTION, tetapi konfirmasinya ditolak server
  // dan tidak ada barisnya yang masuk data (inserted=false di atas).
  const status = validation.blocked
    ? "NEEDS_ATTENTION"
    : input.confirmImmediately
      ? "CONFIRMED"
      : rejected > 0
        ? "NEEDS_ATTENTION"
        : "UPLOADED";
  updateImportRunResult(
    importRunId,
    status,
    accepted,
    rejected,
    now,
    filesMeta,
  );
  if (input.confirmImmediately && !validation.blocked) {
    markImportConfirmed(importRunId, input.uploadedBy, now);
  }
  return {
    importRunId,
    childIdByAlias,
    accepted,
    rejected,
    validation,
    inserted,
    files,
  };
}
