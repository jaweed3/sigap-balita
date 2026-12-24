import type { PosyanduScheduleRule } from "../../../shared/posyanduSchedule";
export type {
  ReminderDraftActionResponse,
  ReminderDraftApproveResponse,
  ReminderDraftView,
} from "../../../shared/types";

/** Laporan impor Tahap 1 (unggah 3 CSV → laporan → konfirmasi bidan). */
export interface ImportFileReport {
  file: string;
  accepted: number;
  rejected: number;
  unchanged?: number;
  updated?: number;
  duplicates?: number;
  conflicts?: number;
}

export interface ImportRowError {
  id: string;
  source_file: string;
  row_number: number;
  error_code: string;
  error_message: string;
  resolution_status: string;
  created_at: string;
}

export interface ImportRunDetail {
  importRun: {
    id: string;
    period_label: string;
    status: string;
    accepted_count: number;
    rejected_count: number;
    unchanged_count?: number;
    updated_count?: number;
    duplicates_count?: number;
    conflicts_count?: number;
    confirmed_by: string | null;
    confirmed_at: string | null;
    created_at: string;
    files: ImportFileReport[];
  };
  errors: ImportRowError[];
  /** Evaluasi threshold penolakan utuh (halaman Validasi Impor). */
  validation: { blocked: boolean; reason: string | null };
}

export interface ImportRowView {
  id: string;
  row_number: number;
  payload: Record<string, string>;
  verdict: "ACCEPTED" | "REJECTED" | "DUPLICATE";
  error_code: string | null;
  error_message: string | null;
}

export interface ImportRowsResult {
  file: string;
  rows: ImportRowView[];
  page: number;
  perPage: number;
  totalPages: number;
  total: number;
  from: number;
  to: number;
}

/** Pengaturan bidan Tahap 0 (aturan pindaian, template, penugasan kader). */
export interface ScanWeights {
  absentCurrent: number;
  absentStreak: number;
  weightNotUp: number;
  immunizationMissed: number;
  immunizationDue: number;
  heightNotMeasured: number;
  ageUnder12: number;
}

export interface BidanScanConfig {
  absent_months_trigger: number;
  weekly_visit_capacity_per_kader: number;
  posyandu_schedule: string | null;
  posyandu_schedule_rule: PosyanduScheduleRule | null;
  weights: ScanWeights;
}

export interface KaderAssignment {
  id: string;
  kader_user_id: string;
  kader_label: string | null;
  rt_rw: string;
  dasawisma: string | null;
}

export interface BidanSettings {
  scan_config: BidanScanConfig;
  message_templates: { REMINDER_PARENT: string; PRE_REMINDER_PARENT: string };
  kader_assignments: KaderAssignment[];
}

export interface ScanConfigPatch {
  absent_months_trigger?: number;
  weekly_visit_capacity_per_kader?: number;
  posyandu_schedule?: string | null;
  posyandu_schedule_rule?: PosyanduScheduleRule | null;
  weights?: Partial<ScanWeights>;
}

/** Pengguna terkelola bidan (DTO GET /api/users). */
export interface ManagedUser {
  id: string;
  username: string;
  email: string | null;
  display_name: string;
  role: "BIDAN" | "KADER";
  is_active: boolean;
  must_change_password: boolean;
  rt_rw: string | null;
}

/** Pratinjau exact POST /api/pre-reminders/preview (UNIDA-506). */
export interface PreReminderPreview {
  ok: boolean;
  posyandu_date: string;
  offset_days: number;
  eligible: number;
  recipients: number;
  skipped_no_phone: number;
  already_sent: number;
  example_message: string | null;
  /** "baileys" = WA asli; "simulated" = simulasi (termasuk sesi demo). */
  provider: string;
}

export interface PreReminderResult {
  ok: boolean;
  posyandu_date: string;
  offset_days: number;
  eligible: number;
  delivered: number;
  queued: number;
  duplicates: number;
  skipped_no_phone: number;
}
