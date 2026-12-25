import type { ImportThresholdResult } from "@server/modules/imports/domain/importValidation";
import type {
  ChildRecord,
  ImmunizationRecord,
  MeasurementRecord,
} from "@server/modules/children/repository/children";
import type { ChildImportFields } from "@server/modules/imports/service/importBundle/payload";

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
  /** Baris baru + diperbarui + tidak berubah yang diterima (verdict ACCEPTED). */
  accepted: number;
  rejected: number;
  /** Subset accepted: baris yang isinya sama persis dengan data lama. */
  unchanged: number;
  /** Subset accepted: baris lama yang fieldnya diperbarui dari file ini. */
  updated: number;
  /** Duplikat di dalam file yang sama — dilewati, di luar threshold tolak. */
  duplicates: number;
  /** Subset accepted: file berbeda dari catatan manual bidan — catatan bidan menang, tidak ditimpa (UJI-02). */
  conflicts: number;
}

export interface ImportBundleResult {
  importRunId: string;
  childIdByAlias: Map<string, string>;
  accepted: number;
  rejected: number;
  /** Baris yang sudah ada tetapi berubah dari impor sebelumnya (upsert-with-diff). */
  updated: number;
  /** Baris yang isinya sama persis dengan data lama (impor ulang identik). */
  unchanged: number;
  /** Duplikat di dalam file yang sama — dilewati tanpa menggagalkan impor. */
  duplicates: number;
  /** Baris yang berbeda dari catatan manual bidan — tidak ditimpa, dicatat sebagai konflik (UJI-02). */
  conflicts: number;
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

export type ImportFileKind = "children" | "measurements" | "immunizations";

export interface BundleVerdictRow {
  file: string;
  row: number;
  payload: Record<string, string>;
  verdict: "ACCEPTED" | "REJECTED" | "DUPLICATE";
  code: string | null;
  message: string | null;
}

export interface BundleRowError {
  file: string;
  row: number;
  payload: Record<string, string>;
  code: string;
  message: string;
}

export interface ChildUpdateDraft {
  id: string;
  fields: ChildImportFields;
}

export interface MeasurementUpdateDraft {
  id: string;
  weight_kg: number;
  height_cm: number | null;
  period_label: string;
  status_marker_from_source: string | null;
}

export interface ImmunizationUpdateDraft {
  id: string;
  dose_status: string;
  date_given: string | null;
  place: string | null;
}

export interface BundleContext {
  posyanduId: string;
  importRunId: string;
  now: string;
  todayIso: string;
  childrenCsv: string;
  measurementsCsv: string;
  immunizationsCsv: string;
  files: Record<ImportFileKind, ImportFileStat>;
  errors: BundleRowError[];
  verdictRows: BundleVerdictRow[];
  updatedCount: number;
  unchangedCount: number;
  conflictCount: number;
  childIdByAlias: Map<string, string>;
  existingChildrenByAlias: Map<string, ChildRecord>;
  existingMeasurementsByKey: Map<string, MeasurementRecord>;
  existingImmunizationsByKey: Map<string, ImmunizationRecord>;
  childDrafts: ChildRecord[];
  childUpdateDrafts: ChildUpdateDraft[];
  measurementDrafts: MeasurementRecord[];
  measurementUpdateDrafts: MeasurementUpdateDraft[];
  immunizationDrafts: ImmunizationRecord[];
  immunizationUpdateDrafts: ImmunizationUpdateDraft[];
}
