/** Umur otomatis dari tanggal lahir (dihitung sistem, tidak diisi bidan). */
export function ageFromDob(dob: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dob);
  if (!m) return null;
  const by = Number(m[1]),
    bm = Number(m[2]),
    bd = Number(m[3]);
  const now = new Date();
  let months = (now.getFullYear() - by) * 12 + (now.getMonth() + 1 - bm);
  if (now.getDate() < bd) months--;
  if (months < 0) return null;
  const y = Math.floor(months / 12);
  const mo = months % 12;
  if (y > 0) return `${y} tahun ${mo} bulan`;
  return mo === 0 ? "baru lahir (kurang dari 1 bulan)" : `${mo} bulan`;
}
