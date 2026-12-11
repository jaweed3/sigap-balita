import Papa from "papaparse";
import { nowIso, uuid } from "../infrastructure/db";
import {
  insertImportRowError,
  insertImportRun,
  updateImportRunResult,
} from "../repositories/imports";
import {
  insertChild,
  insertImmunization,
  insertMeasurement,
} from "../repositories/children";
import { normalizePhone } from "../domain/phone";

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

export interface ImportBundleResult {
  importRunId: string;
  childIdByAlias: Map<string, string>;
  accepted: number;
  rejected: number;
}

function parse<T extends Record<string, string>>(text: string): T[] {
  return Papa.parse<T>(text, { header: true, skipEmptyLines: true }).data;
}

/**
 * Mengimpor satu bundle tidy-CSV (format mengikuti register Format 2 /
 * kohort / e-PPGBM / ASIK). Baris buruk dicatat ke import_row_errors dan
 * tidak menggagalkan seluruh impor.
 */
export async function importBundle(
  input: ImportBundleInput,
): Promise<ImportBundleResult> {
  const now = nowIso();
  const importRunId = uuid();
  const errors: {
    file: string;
    row: number;
    payload: Record<string, string>;
    code: string;
    message: string;
  }[] = [];
  const childIdByAlias = new Map<string, string>();
  let accepted = 0;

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

  const fail = (
    file: string,
    row: number,
    payload: Record<string, string>,
    code: string,
    message: string,
  ) => errors.push({ file, row, payload, code, message });

  const children = parse<Record<string, string>>(input.files.childrenCsv);
  children.forEach((c, i) => {
    const rowNo = i + 2;
    if (!c.child_alias || !c.date_of_birth || !["L", "P"].includes(c.sex)) {
      fail(
        "children.csv",
        rowNo,
        c,
        "INVALID_CHILD",
        "Alias, tanggal lahir, atau jenis kelamin tidak valid",
      );
      return;
    }
    const id = uuid();
    childIdByAlias.set(c.child_alias, id);
    insertChild({
      id,
      posyandu_id: input.posyanduId,
      child_alias: c.child_alias,
      child_name: c.child_name_synthetic || c.child_name || c.child_alias,
      date_of_birth: c.date_of_birth,
      sex: c.sex,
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
    accepted++;
  });

  parse<Record<string, string>>(input.files.measurementsCsv).forEach((m, i) => {
    const rowNo = i + 2;
    const childId = childIdByAlias.get(m.child_alias);
    const weight = Number(m.weight_kg);
    if (!childId) {
      fail(
        "measurements.csv",
        rowNo,
        m,
        "UNKNOWN_CHILD",
        `Alias anak tidak dikenal: ${m.child_alias}`,
      );
      return;
    }
    if (!Number.isFinite(weight) || weight <= 0) {
      fail("measurements.csv", rowNo, m, "INVALID_WEIGHT", "Berat tidak valid");
      return;
    }
    insertMeasurement({
      id: uuid(),
      posyandu_id: input.posyanduId,
      child_id: childId,
      import_run_id: importRunId,
      measured_date: m.measured_date,
      period_label: m.period,
      weight_kg: weight,
      height_cm: m.height_cm ? Number(m.height_cm) : null,
      source: m.source || "POSYANDU",
      status_marker_from_source: m.status_marker_from_source || null,
      created_at: now,
    });
    accepted++;
  });

  parse<Record<string, string>>(input.files.immunizationsCsv).forEach(
    (im, i) => {
      const rowNo = i + 2;
      const childId = childIdByAlias.get(im.child_alias);
      if (!childId) {
        fail(
          "immunizations.csv",
          rowNo,
          im,
          "UNKNOWN_CHILD",
          `Alias anak tidak dikenal: ${im.child_alias}`,
        );
        return;
      }
      if (!["GIVEN", "DUE", "MISSED"].includes(im.dose_status)) {
        fail(
          "immunizations.csv",
          rowNo,
          im,
          "INVALID_STATUS",
          "Status imunisasi tidak valid",
        );
        return;
      }
      insertImmunization({
        id: uuid(),
        posyandu_id: input.posyanduId,
        child_id: childId,
        import_run_id: importRunId,
        antigen: im.antigen,
        dose_status: im.dose_status,
        date_given: im.date_given || null,
        due_date: im.due_date || null,
        place: im.place || null,
        created_at: now,
      });
      accepted++;
    },
  );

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

  updateImportRunResult(
    importRunId,
    input.confirmImmediately ? "IMPORTED" : "NEEDS_ATTENTION",
    accepted,
    errors.length,
    now,
  );
  return { importRunId, childIdByAlias, accepted, rejected: errors.length };
}
