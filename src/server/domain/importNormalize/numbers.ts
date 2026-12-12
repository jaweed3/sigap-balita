/** Angka toleran locale: "9,10" → "9.10", "1.234,5" → "1234.5", "1,234.5" → "1234.5". */
export function parseLooseNumber(value: string): string {
  const t = value.trim().replace(/\s+/g, "");
  if (!t) return t;
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) return t.replace(/,/g, "");
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(t))
    return t.replace(/\./g, "").replace(",", ".");
  if (/^-?\d+,\d+$/.test(t)) return t.replace(",", ".");
  return t;
}
