/**
 * Helper validasi form bersama (UNIDA-504/505): error per field yang
 * terhubung aria, fokus ke error pertama, dan dirty-check snapshot.
 * Logika murni di sini agar teruji tanpa DOM.
 */

export type FieldErrors = Record<string, string>;

export function fieldErrorId(id: string): string {
  return `${id}-error`;
}

export function fieldHelperId(id: string): string {
  return `${id}-helper`;
}

/** aria-describedby menggabungkan helper (bila ada) dan error (bila ada). */
export function describedBy(
  id: string,
  error: string | undefined,
  hasHelper = false,
): string | undefined {
  const parts: string[] = [];
  if (hasHelper) parts.push(fieldHelperId(id));
  if (error) parts.push(fieldErrorId(id));
  return parts.length > 0 ? parts.join(" ") : undefined;
}

export interface RequiredField {
  id: string;
  label: string;
  value: string;
}

/** Error untuk field wajib yang kosong (setelah trim). */
export function requiredErrors(fields: RequiredField[]): FieldErrors {
  const errors: FieldErrors = {};
  for (const f of fields) {
    if (!f.value.trim()) errors[f.id] = `${f.label} wajib diisi.`;
  }
  return errors;
}

export type IntParse =
  { ok: true; value: number } | { ok: false; error: string };

/**
 * Angka bulat wajib dalam rentang. Kosong ditolak eksplisit:
 * Number("") === 0 tidak boleh lolos diam-diam (UNIDA-505).
 */
export function parseIntInRange(
  raw: string,
  label: string,
  min: number,
  max: number,
): IntParse {
  const text = raw.trim();
  if (text === "") return { ok: false, error: `${label} wajib diisi.` };
  const value = Number(text);
  if (!Number.isInteger(value))
    return { ok: false, error: `${label} harus bilangan bulat.` };
  if (value < min || value > max)
    return {
      ok: false,
      error: `${label} harus antara ${min} dan ${max}.`,
    };
  return { ok: true, value };
}

/** Id field error pertama mengikuti urutan tampil (order), bukan urutan objek. */
export function firstErrorId(
  errors: FieldErrors,
  order: string[],
): string | null {
  for (const id of order) if (errors[id]) return id;
  const rest = Object.keys(errors);
  return rest.length > 0 ? rest[0] : null;
}

/** Fokus + gulir ke field error pertama; true bila ada yang difokus. */
export function focusFirstError(errors: FieldErrors, order: string[]): boolean {
  const id = firstErrorId(errors, order);
  if (!id) return false;
  const el = document.getElementById(id);
  if (!el) return false;
  el.focus({ preventScroll: false });
  el.scrollIntoView({ block: "center", behavior: "smooth" });
  return true;
}

/** Snapshot nilai form untuk dirty-check (urutan key konsisten dari pemanggil). */
export function snapshotOf(values: Record<string, unknown>): string {
  return JSON.stringify(values);
}

export function isDirtySnapshot(
  savedSnapshot: string,
  current: Record<string, unknown>,
): boolean {
  return snapshotOf(current) !== savedSnapshot;
}
