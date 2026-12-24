import type { ImportThresholdResult } from "@server/modules/imports/domain/importValidation";
import type { ImportRowErrorRow } from "@server/modules/imports/repository/imports";
import type { ImportFileStat } from "@server/modules/imports/service/importService";

export interface ImportFileReport extends ImportFileStat {
  file: string;
}

export interface ImportRunSummary {
  id: string;
  period_label: string;
  status: string;
  accepted_count: number;
  rejected_count: number;
  /** Baris yang sudah sama persis dengan data lama (impor ulang identik). */
  unchanged_count: number;
  /** Baris lama yang diperbarui fieldnya oleh impor ini. */
  updated_count: number;
  /** Duplikat di dalam file yang sama — dilewati, bukan penolakan. */
  duplicates_count: number;
  /** Baris yang berbeda dari catatan manual bidan — tidak ditimpa (UJI-02). */
  conflicts_count: number;
  confirmed_by: string | null;
  confirmed_at: string | null;
  created_at: string;
  files: ImportFileReport[];
}

export interface ImportRunDetail {
  importRun: ImportRunSummary;
  errors: ImportRowErrorRow[];
  /** Hasil evaluasi threshold penolakan utuh (halaman Validasi Impor). */
  validation: ImportThresholdResult;
}

export const IMPORT_FILES = [
  "children.csv",
  "measurements.csv",
  "immunizations.csv",
] as const;
export type ImportFileName = (typeof IMPORT_FILES)[number];

export interface ImportRowView {
  id: string;
  row_number: number;
  payload: Record<string, string>;
  verdict: "ACCEPTED" | "REJECTED" | "DUPLICATE";
  error_code: string | null;
  error_message: string | null;
}

export interface ImportRowsResult {
  file: ImportFileName;
  rows: ImportRowView[];
  page: number;
  perPage: number;
  totalPages: number;
  total: number;
  from: number;
  to: number;
}

export const CONFIRMABLE_STATUSES = ["UPLOADED", "NEEDS_ATTENTION"];
export const CONFIRMED_STATUSES = ["CONFIRMED", "IMPORTED"];
