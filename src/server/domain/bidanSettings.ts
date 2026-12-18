/**
 * Pengaturan bidan (Fondasi Tahap 0) — resolusi & validasi murni.
 *
 * `scan_config` posyandu adalah JSON longgar di DB; fungsi di sini yang
 * mengubahnya menjadi nilai efektif yang dipakai scanner, dan yang
 * menolak patch bidan yang di luar rentang sebelum disimpan. Parse
 * bersifat lenient per field (field rusak jatuh ke bawaan) sedangkan
 * patch dari UI divalidasi ketat.
 */
import {
  parseScheduleRule,
  validateScheduleRule,
  type PosyanduScheduleRule,
} from "../../shared/posyanduSchedule";

export interface ScanWeights {
  absentCurrent: number;
  absentStreak: number;
  weightNotUp: number;
  immunizationMissed: number;
  immunizationDue: number;
  heightNotMeasured: number;
  ageUnder12: number;
}

export const DEFAULT_SCAN_WEIGHTS: ScanWeights = {
  absentCurrent: 20,
  absentStreak: 30,
  weightNotUp: 25,
  immunizationMissed: 25,
  immunizationDue: 15,
  heightNotMeasured: 10,
  ageUnder12: 10,
};

export const WEIGHT_KEYS = Object.keys(
  DEFAULT_SCAN_WEIGHTS,
) as (keyof ScanWeights)[];

export interface ResolvedScanConfig {
  /** Bulan absen beruntun minimal pemicu flag absen (default 1 = absen bulan berjalan). */
  absentMonthsTrigger: number;
  /** Kapasitas kunjungan per kader per minggu (panduan beban, ditampilkan di workload). */
  weeklyVisitCapacityPerKader: number;
  posyanduSchedule: string | null;
  /** Aturan jadwal terstruktur untuk pengingat pra-hari-H (null = belum diatur). */
  posyanduScheduleRule: PosyanduScheduleRule | null;
  weights: ScanWeights;
}

export const DEFAULT_SCAN_CONFIG: ResolvedScanConfig = {
  absentMonthsTrigger: 1,
  weeklyVisitCapacityPerKader: 6,
  posyanduSchedule: null,
  posyanduScheduleRule: null,
  weights: { ...DEFAULT_SCAN_WEIGHTS },
};

function asRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value === "string") {
    try {
      const parsed: unknown = JSON.parse(value);
      return asRecord(parsed);
    } catch {
      return null;
    }
  }
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function validWeight(value: unknown, fallback: number): number {
  return typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 100
    ? value
    : fallback;
}

function validPositiveInt(value: unknown, fallback: number): number {
  return typeof value === "number" &&
    Number.isFinite(value) &&
    Math.floor(value) >= 1
    ? Math.floor(value)
    : fallback;
}

/** Nilai efektif scanner dari `scan_config` DB (JSON string atau objek). */
export function parseScanConfig(
  raw: string | Record<string, unknown> | null | undefined,
): ResolvedScanConfig {
  const cfg = asRecord(raw ?? null) ?? {};
  const rawWeights = asRecord(cfg.weights) ?? {};
  const weights = {} as ScanWeights;
  for (const key of WEIGHT_KEYS) {
    weights[key] = validWeight(rawWeights[key], DEFAULT_SCAN_WEIGHTS[key]);
  }
  const schedule =
    typeof cfg.posyandu_schedule === "string" &&
    cfg.posyandu_schedule.trim() !== ""
      ? cfg.posyandu_schedule.trim()
      : null;
  return {
    absentMonthsTrigger: validPositiveInt(
      cfg.absent_months_trigger,
      DEFAULT_SCAN_CONFIG.absentMonthsTrigger,
    ),
    weeklyVisitCapacityPerKader: validPositiveInt(
      cfg.weekly_visit_capacity_per_kader,
      DEFAULT_SCAN_CONFIG.weeklyVisitCapacityPerKader,
    ),
    posyanduSchedule: schedule,
    posyanduScheduleRule: parseScheduleRule(cfg.posyandu_schedule_rule),
    weights,
  };
}

export interface ScanConfigPatch {
  absent_months_trigger?: number;
  weekly_visit_capacity_per_kader?: number;
  posyandu_schedule?: string | null;
  posyandu_schedule_rule?: PosyanduScheduleRule | null;
  weights?: Partial<ScanWeights>;
}

const PATCH_KEYS = new Set([
  "absent_months_trigger",
  "weekly_visit_capacity_per_kader",
  "posyandu_schedule",
  "posyandu_schedule_rule",
  "weights",
]);

function intInRange(value: unknown, min: number, max: number): number | null {
  return typeof value === "number" &&
    Number.isInteger(value) &&
    value >= min &&
    value <= max
    ? value
    : null;
}

/** Validasi ketat patch Pengaturan bidan — rentang ditegakkan di sini (server), bukan hanya UI. */
export function validateScanConfigPatch(
  input: unknown,
): { patch: ScanConfigPatch } | { error: string } {
  const obj = asRecord(input);
  if (!obj) return { error: "Pengaturan pindaian tidak valid" };
  for (const key of Object.keys(obj)) {
    if (!PATCH_KEYS.has(key)) {
      return { error: `Pengaturan tidak dikenal: ${key}` };
    }
  }
  const patch: ScanConfigPatch = {};
  if ("absent_months_trigger" in obj) {
    const v = intInRange(obj.absent_months_trigger, 1, 6);
    if (v === null)
      return { error: "Ambang absen harus bilangan bulat 1–6 bulan" };
    patch.absent_months_trigger = v;
  }
  if ("weekly_visit_capacity_per_kader" in obj) {
    const v = intInRange(obj.weekly_visit_capacity_per_kader, 1, 50);
    if (v === null)
      return {
        error: "Kapasitas kunjungan kader harus bilangan bulat 1–50 per minggu",
      };
    patch.weekly_visit_capacity_per_kader = v;
  }
  if ("posyandu_schedule" in obj) {
    const raw = obj.posyandu_schedule;
    if (raw !== null && typeof raw !== "string")
      return { error: "Jadwal posyandu harus teks" };
    const text = typeof raw === "string" ? raw.trim() : "";
    if (text.length > 200)
      return { error: "Jadwal posyandu maksimal 200 karakter" };
    patch.posyandu_schedule = text === "" ? null : text;
  }
  if ("posyandu_schedule_rule" in obj) {
    const checked = validateScheduleRule(obj.posyandu_schedule_rule);
    if ("error" in checked) return { error: checked.error };
    patch.posyandu_schedule_rule = checked.rule;
  }
  if ("weights" in obj) {
    const w = asRecord(obj.weights);
    if (!w) return { error: "Bobot skor harus berupa objek" };
    const weights: Partial<ScanWeights> = {};
    for (const [key, value] of Object.entries(w)) {
      if (!(WEIGHT_KEYS as string[]).includes(key)) {
        return { error: `Bobot tidak dikenal: ${key}` };
      }
      const v = intInRange(value, 0, 100);
      if (v === null)
        return { error: `Bobot ${key} harus bilangan bulat 0–100` };
      weights[key as keyof ScanWeights] = v;
    }
    patch.weights = weights;
  }
  if (Object.keys(patch).length === 0) {
    return { error: "Tidak ada pengaturan yang diubah" };
  }
  return { patch };
}

/**
 * Gabungkan patch ke record scan_config yang ada: bobot digabung per key
 * (bukan menimpa seluruh objek) dan key lain (mis. katalog antigens)
 * tidak disentuh.
 */
export function mergeScanConfigPatch(
  current: Record<string, unknown>,
  patch: ScanConfigPatch,
): Record<string, unknown> {
  const merged: Record<string, unknown> = { ...current };
  if (patch.absent_months_trigger !== undefined)
    merged.absent_months_trigger = patch.absent_months_trigger;
  if (patch.weekly_visit_capacity_per_kader !== undefined)
    merged.weekly_visit_capacity_per_kader =
      patch.weekly_visit_capacity_per_kader;
  if (patch.posyandu_schedule !== undefined) {
    if (patch.posyandu_schedule === null) delete merged.posyandu_schedule;
    else merged.posyandu_schedule = patch.posyandu_schedule;
  }
  if (patch.posyandu_schedule_rule !== undefined) {
    if (patch.posyandu_schedule_rule === null)
      delete merged.posyandu_schedule_rule;
    else merged.posyandu_schedule_rule = patch.posyandu_schedule_rule;
  }
  if (patch.weights) {
    const currentWeights = asRecord(current.weights) ?? {};
    merged.weights = { ...currentWeights, ...patch.weights };
  }
  return merged;
}

/** Template pengingat ibu yang boleh disimpan bidan: wajib placeholder {mother} & {kader}. */
export function validateReminderTemplate(
  text: unknown,
): { text: string } | { error: string } {
  if (typeof text !== "string") return { error: "Template pesan harus teks" };
  const trimmed = text.trim();
  if (trimmed.length < 10 || trimmed.length > 1000) {
    return { error: "Template pesan harus 10–1000 karakter" };
  }
  if (!trimmed.includes("{mother}") || !trimmed.includes("{kader}")) {
    return {
      error:
        "Template wajib mengandung placeholder {mother} (nama ibu) dan {kader} (nama kader)",
    };
  }
  return { text: trimmed };
}
