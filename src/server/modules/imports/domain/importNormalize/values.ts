import { normalizeSex } from "@server/modules/messages/domain/parentRegister/fieldValues";

export function looseSex(value: string): string {
  const t = value.trim().toLowerCase();
  if (!t) return t;
  if (t.startsWith("laki") || t === "l") return "L";
  if (t.startsWith("perempuan") || t.startsWith("wanita") || t === "p")
    return "P";
  return normalizeSex(value) ?? value.trim();
}

export function looseDoseStatus(value: string): string {
  const t = value
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_");
  if (t === "DIBERIKAN" || t === "SUDAH_DIBERIKAN" || t === "SELESAI")
    return "GIVEN";
  if (t === "JATUH_TEMPO" || t === "TERJADWAL") return "DUE";
  if (t === "TERLEWAT") return "MISSED";
  return t;
}

export function looseHasKia(value: string): string {
  const t = value.trim().toUpperCase();
  if (["YA", "Y", "TRUE", "1", "PUNYA", "ADA"].includes(t)) return "YA";
  if (["TIDAK", "T", "FALSE", "0", "TIDAK_PUNYA"].includes(t)) return "TIDAK";
  return value.trim();
}

export function looseMarker(value: string): string {
  const t = value.trim();
  if (!t) return t;
  if (/bgm/i.test(t)) return "BGM";
  if (/normal/i.test(t)) return "NORMAL";
  return t;
}
