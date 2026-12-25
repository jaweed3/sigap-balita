import { pad2 } from "@server/modules/messages/domain/parentRegister/dates";

/** "perempuan"/"wanita" → P; "laki-laki"/"lelaki"/"pria" (beserta singkatan L/P) → L. */
export function normalizeSex(raw: unknown): "L" | "P" | null {
  if (typeof raw !== "string") return null;
  const s = raw.trim().toLowerCase();
  if (/^(p|perempuan|wanita|putri)$/.test(s)) return "P";
  if (/^(l|laki-laki|lelaki|pria|putra)$/.test(s)) return "L";
  return null;
}

/** "rt 1 rw 5" / "RT01/RW05" / "RW1, RT1" → "RT 01/RW 05" (urutan bebas, rentang masuk akal 1–99). */
export function normalizeRtRw(raw: string): string | null {
  const rt = raw.match(/\brt\s*0*(\d{1,3})\b/i)?.[1];
  if (!rt) return null;
  const rtNum = Number(rt);
  if (rtNum < 1 || rtNum > 99) return null;
  const rw = raw.match(/\brw\s*0*(\d{1,3})\b/i)?.[1];
  if (!rw) return `RT ${pad2(rtNum)}`;
  const rwNum = Number(rw);
  // RW di luar rentang dibuang saja — RT yang valid tetap dipakai.
  return rwNum >= 1 && rwNum <= 99
    ? `RT ${pad2(rtNum)}/RW ${pad2(rwNum)}`
    : `RT ${pad2(rtNum)}`;
}
