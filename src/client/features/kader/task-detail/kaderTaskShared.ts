export const SAJI_ITEMS = [
  { key: "salam", letter: "S", label: "Salam" },
  { key: "ajak", letter: "A", label: "Ajak bicara" },
  { key: "jelaskan", letter: "J", label: "Jelaskan" },
  { key: "ingatkan", letter: "I", label: "Ingatkan KIA" },
] as const;

export function fmtWhen(v: unknown): string {
  if (!v) return "";
  const s = String(v).replace("T", " ").slice(0, 16);
  return s;
}
