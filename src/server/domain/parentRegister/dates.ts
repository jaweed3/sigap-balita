const MONTHS_ID: Record<string, number> = {
  januari: 1,
  februari: 2,
  maret: 3,
  april: 4,
  mei: 5,
  juni: 6,
  juli: 7,
  agustus: 8,
  september: 9,
  oktober: 10,
  november: 11,
  desember: 12,
};

export function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/** Tanggal Indonesia → yyyy-mm-dd. Mendukung 2025-03-12, 12-03-2025, "12 Maret 2025". */
export function parseIndonesianDate(raw: string): string | null {
  const s = raw.trim().toLowerCase();
  let y = 0,
    m = 0,
    d = 0;
  const matchIso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  const matchDmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  const matchNamed = s.match(/^(\d{1,2})\s+([a-z]+)\s+(\d{4})$/);
  let match = matchIso;
  if (match) {
    [, y, m, d] = match.map(Number) as unknown as [
      string,
      number,
      number,
      number,
    ];
  } else if (matchDmy) {
    const [, dd, mm, yy] = matchDmy;
    d = Number(dd);
    m = Number(mm);
    y = Number(yy);
  } else if (matchNamed) {
    match = matchNamed;
    const month = MONTHS_ID[match[2]];
    if (!month) return null;
    d = Number(match[1]);
    m = month;
    y = Number(match[3]);
  } else {
    return null;
  }
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  )
    return null;
  return `${y}-${pad2(m)}-${pad2(d)}`;
}
