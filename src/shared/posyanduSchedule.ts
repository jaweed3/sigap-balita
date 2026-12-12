/**
 * Aturan jadwal hari buka posyandu yang terstruktur — dipakai pengingat
 * pra-hari-H (H-2/H-1/hari-H). Dua bentuk yang umum di lapangan:
 * tanggal tetap tiap bulan, atau minggu ke-n pada hari tertentu
 * (mis. Sabtu pertama). Parse bersifat lenient (regel rusak = tidak ada
 * aturan); validasi patch dari UI bersifat ketat di server.
 */
export type PosyanduScheduleRule =
  | { kind: "day_of_month"; day: number }
  | { kind: "nth_weekday"; weekday: number; nth: number };

const WEEKDAY_LABELS_ID = [
  "Minggu",
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
] as const;
const NTH_LABELS_ID = [
  "",
  "pertama",
  "kedua",
  "ketiga",
  "keempat",
  "kelima",
] as const;

function isIntInRange(v: unknown, min: number, max: number): v is number {
  return typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;
}

/** Parse lenient dari JSON scan_config — bentuk tak dikenal menjadi null. */
export function parseScheduleRule(raw: unknown): PosyanduScheduleRule | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (r.kind === "day_of_month" && isIntInRange(r.day, 1, 28)) {
    return { kind: "day_of_month", day: r.day };
  }
  if (
    r.kind === "nth_weekday" &&
    isIntInRange(r.weekday, 0, 6) &&
    isIntInRange(r.nth, 1, 5)
  ) {
    return { kind: "nth_weekday", weekday: r.weekday, nth: r.nth };
  }
  return null;
}

/** Validasi ketat patch bidan — null berarti hapus aturan. */
export function validateScheduleRule(
  raw: unknown,
): { rule: PosyanduScheduleRule | null } | { error: string } {
  if (raw === null) return { rule: null };
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { error: "Aturan jadwal posyandu tidak valid" };
  }
  const r = raw as Record<string, unknown>;
  for (const key of Object.keys(r)) {
    if (!["kind", "day", "weekday", "nth"].includes(key)) {
      return { error: `Aturan jadwal tidak dikenal: ${key}` };
    }
  }
  if (r.kind === "day_of_month") {
    if (!isIntInRange(r.day, 1, 28)) {
      return { error: "Tanggal hari buka harus bilangan bulat 1–28" };
    }
    return { rule: { kind: "day_of_month", day: r.day } };
  }
  if (r.kind === "nth_weekday") {
    if (!isIntInRange(r.weekday, 0, 6)) {
      return { error: "Hari buka harus bilangan 0–6 (Minggu–Sabtu)" };
    }
    if (!isIntInRange(r.nth, 1, 5)) {
      return { error: "Urutan minggu harus bilangan bulat 1–5" };
    }
    return { rule: { kind: "nth_weekday", weekday: r.weekday, nth: r.nth } };
  }
  return { error: "Jenis aturan jadwal posyandu tidak dikenal" };
}

export function parseIsoDateOnly(value?: string | null): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((value ?? "").trim());
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === mo - 1 &&
    dt.getUTCDate() === d
  );
}

function fmtIso(y: number, mo: number, d: number): string {
  return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** Tanggal hari buka pada satu bulan (null bila minggu ke-5 tidak ada di bulan itu). */
export function posyanduDateInMonth(
  rule: PosyanduScheduleRule,
  year: number,
  month: number,
): string | null {
  if (rule.kind === "day_of_month") return fmtIso(year, month, rule.day);
  const firstDow = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const day = 1 + ((rule.weekday - firstDow + 7) % 7) + (rule.nth - 1) * 7;
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (dt.getUTCMonth() !== month - 1) return null;
  return fmtIso(year, month, day);
}

export function isPosyanduDate(
  rule: PosyanduScheduleRule,
  isoDate: string,
): boolean {
  if (!parseIsoDateOnly(isoDate)) return false;
  const [y, m] = isoDate.split("-").map(Number);
  return posyanduDateInMonth(rule, y, m) === isoDate;
}

/** Tanggal hari buka berikutnya mulai dari fromIso (inklusif). */
export function nextPosyanduDate(
  rule: PosyanduScheduleRule,
  fromIso: string,
): string | null {
  if (!parseIsoDateOnly(fromIso)) return null;
  let [y, m] = fromIso.split("-").map(Number);
  for (let i = 0; i < 3; i++) {
    const candidate = posyanduDateInMonth(rule, y, m);
    if (candidate && candidate >= fromIso) return candidate;
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return null;
}

export function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d) + days * 86_400_000);
  return fmtIso(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

export function scheduleRuleLabel(rule: PosyanduScheduleRule): string {
  if (rule.kind === "day_of_month") return `Tanggal ${rule.day} tiap bulan`;
  return `${WEEKDAY_LABELS_ID[rule.weekday]} ${NTH_LABELS_ID[rule.nth]} tiap bulan`;
}
