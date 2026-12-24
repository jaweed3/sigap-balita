export interface IsoDateParts {
  y: number;
  m: number;
  d: number;
  utc: number;
}

/** Tanggal ISO nyata saja; “2026-02-30”/teks bebas ditolak, bukan dikoreksi diam-diam. */
export function parseIsoDate(value?: string | null): IsoDateParts | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((value ?? "").trim());
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const utc = Date.UTC(y, m - 1, d);
  const dt = new Date(utc);
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  )
    return null;
  return { y, m, d, utc };
}

export function ageMonthsFractional(
  dob: IsoDateParts,
  at: IsoDateParts,
): number {
  return (at.y - dob.y) * 12 + (at.m - dob.m) + (at.d - dob.d) / 30.4375;
}
