import type {
  ChildInput,
  DataQualityIssueCode,
  DataVerificationItem,
  ImmunizationInput,
  MeasurementInput,
} from "@shared/types";
import {
  isValidIsoDate,
  isValidPeriodLabel,
} from "@server/modules/imports/domain/importValidation";

/**
 * Penilaian kualitas data register secara deterministik (UNIDA-533).
 * Fokusnya hanya kelengkapan, kebacaan, kesegaran, dan konsistensi catatan,
 * bukan diagnosis atau penilaian akurasi klinis. Semua batas di sini adalah
 * aturan kualitas data, bukan ambang gizi.
 */

/** Catatan timbang terakhir lebih tua dari ini dianggap terlalu basi untuk tren. */
export const STALE_MEASUREMENT_MONTHS = 3;

const MAX_WEIGHT_KG = 100;
const MIN_HEIGHT_CM = 20;
const MAX_HEIGHT_CM = 200;
const MAX_ABS_WEIGHT_CHANGE_KG = 15;
const MAX_REL_WEIGHT_CHANGE = 0.5;
const VALID_SEXES = new Set(["L", "P"]);
const VALID_DOSE_STATUSES = new Set(["GIVEN", "DUE", "MISSED"]);

interface IssueCollector {
  codes: DataQualityIssueCode[];
  reasons: string[];
  add(code: DataQualityIssueCode, reason: string): void;
}

function collector(): IssueCollector {
  const seenCodes = new Set<DataQualityIssueCode>();
  const seenReasons = new Set<string>();
  return {
    codes: [],
    reasons: [],
    add(code, reason) {
      if (!seenCodes.has(code)) {
        seenCodes.add(code);
        this.codes.push(code);
      }
      if (!seenReasons.has(reason)) {
        seenReasons.add(reason);
        this.reasons.push(reason);
      }
    },
  };
}

function periodEndIso(period: string): string {
  const [year, month] = period.split("-").map(Number);
  const d = new Date(Date.UTC(year, month, 0));
  return d.toISOString().slice(0, 10);
}

function monthsBetweenPeriods(from: string, to: string): number {
  const [fy, fm] = from.split("-").map(Number);
  const [ty, tm] = to.split("-").map(Number);
  return (ty - fy) * 12 + (tm - fm);
}

function daysBetweenDates(from: string, to: string): number {
  const a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${to}T00:00:00Z`);
  return (b - a) / 86_400_000;
}

function validWeight(kg: number): boolean {
  return Number.isFinite(kg) && kg > 0 && kg < MAX_WEIGHT_KG;
}

function validHeight(cm: number | null | undefined): boolean {
  if (cm == null) return true; // tinggi opsional di register
  return Number.isFinite(cm) && cm >= MIN_HEIGHT_CM && cm <= MAX_HEIGHT_CM;
}

function checkChildFields(
  child: ChildInput,
  duplicateAliases: Set<string>,
  period: string,
  issues: IssueCollector,
): boolean {
  let validDob = false;
  if (
    !child.child_alias?.trim() ||
    !child.rt_rw?.trim() ||
    !VALID_SEXES.has(child.sex?.trim())
  ) {
    issues.add(
      "KEY_FIELD_MISSING",
      "Alias, wilayah RT/RW, atau jenis kelamin kosong/tidak valid di register.",
    );
  }
  if (duplicateAliases.has(child.child_alias.trim().toLowerCase())) {
    issues.add(
      "DUPLICATE_CHILD_ALIAS",
      "Alias anak tercatat lebih dari sekali di register.",
    );
  }
  const dob = child.date_of_birth?.trim() ?? "";
  if (isValidIsoDate(dob)) {
    validDob = true;
    // Anak yang lahir setelah awal periode belum masuk sasaran pindaian,
    // sama seperti aturan eligibility di scanMissingServices.
    if (dob > `${period}-01`) return false;
  } else {
    issues.add(
      "INVALID_DATE_OF_BIRTH",
      "Tanggal lahir kosong atau tidak bisa dibaca (format YYYY-MM-DD).",
    );
  }
  return validDob;
}

function checkMeasurementRows(
  rows: MeasurementInput[],
  dob: string | null,
  period: string,
  issues: IssueCollector,
): void {
  if (rows.length === 0) {
    issues.add(
      "NO_MEASUREMENT",
      "Belum ada catatan timbang sama sekali di register.",
    );
    return;
  }
  const periodEnd = periodEndIso(period);

  for (const row of rows) {
    const dated = isValidIsoDate(row.measured_date);
    const labelled = isValidPeriodLabel(row.period_label);
    if (!dated) {
      issues.add(
        "INVALID_MEASUREMENT_DATE",
        "Ada tanggal penimbangan yang kosong atau tidak bisa dibaca.",
      );
    }
    if (!labelled) {
      issues.add(
        "INVALID_MEASUREMENT_PERIOD",
        "Ada periode penimbangan yang kosong atau tidak bisa dibaca.",
      );
    }
    if (
      dated &&
      labelled &&
      row.measured_date.slice(0, 7) !== row.period_label
    ) {
      issues.add(
        "DATE_PERIOD_MISMATCH",
        `Tanggal penimbangan ${row.measured_date} tidak cocok dengan periode ${row.period_label}.`,
      );
    }
    if (dated && row.measured_date > periodEnd) {
      issues.add(
        "MEASUREMENT_AFTER_PERIOD",
        `Tanggal penimbangan ${row.measured_date} melebihi periode pindaian ${period}.`,
      );
    }
    if (dated && dob && row.measured_date < dob) {
      issues.add(
        "MEASUREMENT_BEFORE_BIRTH",
        `Tanggal penimbangan ${row.measured_date} lebih awal dari tanggal lahir.`,
      );
    }
    if (!validWeight(row.weight_kg)) {
      issues.add(
        "INVALID_WEIGHT",
        "Ada berat badan kosong atau di luar rentang yang masuk akal (lebih dari 0 dan kurang dari 100 kg).",
      );
    }
    if (!validHeight(row.height_cm)) {
      issues.add(
        "INVALID_HEIGHT",
        "Ada tinggi badan di luar rentang yang masuk akal (20 sampai 200 cm).",
      );
    }
  }

  const byPeriod = new Map<string, MeasurementInput[]>();
  for (const row of rows) {
    if (!isValidPeriodLabel(row.period_label)) continue;
    const arr = byPeriod.get(row.period_label) ?? [];
    arr.push(row);
    byPeriod.set(row.period_label, arr);
  }
  for (const [label, group] of byPeriod) {
    if (group.length <= 1) continue;
    issues.add(
      "DUPLICATE_MEASUREMENT_PERIOD",
      `Ada ${group.length} catatan timbang pada periode ${label}.`,
    );
    const signatures = new Set(
      group.map(
        (r) =>
          `${r.weight_kg}|${r.height_cm ?? ""}|${r.status_marker_from_source ?? ""}`,
      ),
    );
    if (signatures.size > 1) {
      issues.add(
        "CONFLICTING_MEASUREMENT",
        `Catatan timbang periode ${label} saling bertentangan (berat, tinggi, atau penanda sumber berbeda).`,
      );
    }
  }

  const comparable = rows
    .filter((r) => isValidIsoDate(r.measured_date) && validWeight(r.weight_kg))
    .sort((a, b) => a.measured_date.localeCompare(b.measured_date));
  for (let i = 1; i < comparable.length; i++) {
    const prev = comparable[i - 1];
    const curr = comparable[i];
    const days = daysBetweenDates(prev.measured_date, curr.measured_date);
    if (days < 0 || days > 90) continue;
    const delta = Math.abs(curr.weight_kg - prev.weight_kg);
    const relative = delta / Math.min(prev.weight_kg, curr.weight_kg);
    if (
      delta > MAX_ABS_WEIGHT_CHANGE_KG ||
      (delta > 5 && relative > MAX_REL_WEIGHT_CHANGE)
    ) {
      issues.add(
        "IMPLAUSIBLE_WEIGHT_CHANGE",
        `Selisih berat antara penimbangan ${prev.period_label} dan ${curr.period_label} terlalu jauh untuk dijadikan tren.`,
      );
    }
  }

  const latestPeriod = [...byPeriod.keys()].sort().at(-1);
  if (
    latestPeriod &&
    monthsBetweenPeriods(latestPeriod, period) > STALE_MEASUREMENT_MONTHS
  ) {
    issues.add(
      "STALE_LATEST_MEASUREMENT",
      `Catatan timbang terakhir pada ${latestPeriod} terlalu lama dari periode ${period} untuk menyimpulkan tren.`,
    );
  }
}

function checkImmunizationRows(
  rows: ImmunizationInput[],
  issues: IssueCollector,
): void {
  const byAntigen = new Map<string, ImmunizationInput[]>();
  for (const row of rows) {
    const antigen = row.antigen?.trim() ?? "";
    if (!antigen) {
      issues.add(
        "EMPTY_IMMUNIZATION_ANTIGEN",
        "Ada catatan imunisasi tanpa jenis vaksin.",
      );
    } else {
      const arr = byAntigen.get(antigen.toUpperCase()) ?? [];
      arr.push(row);
      byAntigen.set(antigen.toUpperCase(), arr);
    }
    if (!VALID_DOSE_STATUSES.has(row.dose_status)) {
      issues.add(
        "INVALID_IMMUNIZATION_STATUS",
        `Status imunisasi ${antigen || "tanpa jenis"} tidak dikenal di register.`,
      );
    }
    if (!isValidIsoDate(row.due_date ?? "")) {
      issues.add(
        "IMMUNIZATION_MISSING_DATE",
        `Imunisasi ${antigen || "tanpa jenis"} tidak memiliki tanggal yang bisa dibaca.`,
      );
    }
  }

  for (const [antigen, group] of byAntigen) {
    if (group.length <= 1) continue;
    const signatures = new Set(
      group.map((r) => `${r.dose_status}|${r.due_date ?? ""}`),
    );
    if (signatures.size < group.length) {
      issues.add(
        "DUPLICATE_IMMUNIZATION",
        `Imunisasi ${antigen} tercatat ganda pada status yang sama.`,
      );
    }
    if (new Set(group.map((r) => r.dose_status)).size > 1) {
      issues.add(
        "CONFLICTING_IMMUNIZATION",
        `Status imunisasi ${antigen} bertentangan antar catatan.`,
      );
    }
  }
}

/**
 * Kembalikan daftar balita aktif dengan masalah kualitas data beserta alasan
 * bahasa Indonesia. Balita tanpa masalah tidak muncul di daftar ini.
 */
export function assessDataQuality(input: {
  children: ChildInput[];
  measurements: MeasurementInput[];
  immunizations: ImmunizationInput[];
  period: string;
}): DataVerificationItem[] {
  const aliasCounts = new Map<string, number>();
  for (const c of input.children) {
    const key = c.child_alias?.trim().toLowerCase() ?? "";
    if (key) aliasCounts.set(key, (aliasCounts.get(key) ?? 0) + 1);
  }
  const duplicateAliases = new Set(
    [...aliasCounts.entries()].filter(([, n]) => n > 1).map(([a]) => a),
  );
  const byChildMeasurements = new Map<string, MeasurementInput[]>();
  for (const m of input.measurements) {
    const arr = byChildMeasurements.get(m.child_id) ?? [];
    arr.push(m);
    byChildMeasurements.set(m.child_id, arr);
  }
  const byChildImmunizations = new Map<string, ImmunizationInput[]>();
  for (const im of input.immunizations) {
    const arr = byChildImmunizations.get(im.child_id) ?? [];
    arr.push(im);
    byChildImmunizations.set(im.child_id, arr);
  }

  const items: DataVerificationItem[] = [];
  for (const child of input.children) {
    if (child.status !== "ACTIVE") continue;
    const issues = collector();
    const validDob = checkChildFields(
      child,
      duplicateAliases,
      input.period,
      issues,
    );
    if (!validDob && !issues.codes.includes("INVALID_DATE_OF_BIRTH")) continue;
    checkMeasurementRows(
      byChildMeasurements.get(child.id) ?? [],
      validDob ? child.date_of_birth.trim() : null,
      input.period,
      issues,
    );
    checkImmunizationRows(byChildImmunizations.get(child.id) ?? [], issues);
    if (issues.codes.length > 0) {
      items.push({
        child_id: child.id,
        child_alias: child.child_alias,
        rt_rw: child.rt_rw,
        issue_codes: issues.codes,
        reasons: issues.reasons,
      });
    }
  }
  return items.sort(
    (a, b) =>
      a.child_alias.localeCompare(b.child_alias) ||
      a.child_id.localeCompare(b.child_id),
  );
}
