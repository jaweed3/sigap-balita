import {
  isValidIsoDate,
  isValidPeriodLabel,
} from "@server/modules/imports/domain/importValidation";
import { parseIndonesianDate } from "@server/modules/messages/domain/parentRegister/dates";

/** Serial tanggal Excel (hari sejak 1899-12-30) → ISO, atau null bila di luar rentang. */
export function excelSerialToIso(value: string): string | null {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 20_000 || n > 90_000) return null;
  const days = Math.floor(n);
  const date = new Date(Date.UTC(1899, 11, 30) + days * 86_400_000);
  return date.toISOString().slice(0, 10);
}

/**
 * Tanggal toleran → ISO bila dikenali, selain itu kembalikan nilai asli
 * (validator yang menolak). Format: YYYY-MM-DD, datetime ISO, DD/MM/YYYY,
 * DD-MM-YYYY, "17 Agustus 2025", serial Excel.
 */
export function parseLooseDate(value: string): string {
  const t = value.trim();
  if (!t) return t;
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  if (/^\d{4}-\d{2}-\d{2}[ T]/.test(t)) return t.slice(0, 10);
  const ymd = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(t);
  if (ymd) {
    return `${ymd[1]}-${ymd[2].padStart(2, "0")}-${ymd[3].padStart(2, "0")}`;
  }
  if (/^\d{4,6}(\.\d+)?$/.test(t)) {
    const iso = excelSerialToIso(t);
    if (iso) return iso;
  }
  return parseIndonesianDate(t) ?? t;
}

const MONTHS_ID: Record<string, number> = {
  januari: 1,
  jan: 1,
  februari: 2,
  feb: 2,
  maret: 3,
  mar: 3,
  april: 4,
  apr: 4,
  mei: 5,
  juni: 6,
  jun: 6,
  juli: 7,
  jul: 7,
  agustus: 8,
  agu: 8,
  ags: 8,
  september: 9,
  sep: 9,
  oktober: 10,
  okt: 10,
  november: 11,
  nov: 11,
  desember: 12,
  des: 12,
};

/** Periode toleran: "2026-10", "2026/10", "Oktober 2026" → YYYY-MM bila dikenali. */
export function parseLoosePeriod(value: string): string {
  const t = value.trim();
  if (isValidPeriodLabel(t)) return t;
  const slash = /^(\d{4})[/-](\d{1,2})$/.exec(t);
  if (slash) {
    const candidate = `${slash[1]}-${slash[2].padStart(2, "0")}`;
    if (isValidPeriodLabel(candidate)) return candidate;
  }
  const named = /^([a-z]+)\s+(\d{4})$/i.exec(t);
  if (named) {
    const month = MONTHS_ID[named[1].toLowerCase()];
    if (month) return `${named[2]}-${String(month).padStart(2, "0")}`;
  }
  return t;
}

/** Tanggal ISO final yang benar-benar valid menurut validator impor. */
export function isUsableImportDate(value: string): boolean {
  return isValidIsoDate(parseLooseDate(value));
}
