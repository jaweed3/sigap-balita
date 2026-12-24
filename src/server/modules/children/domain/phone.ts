/**
 * Normalisasi nomor WhatsApp Indonesia (domain murni).
 * Format kanonik: digit internasional tanpa "+", mis. 6281234567890.
 * Nomor disimpan dalam bentuk ini di children.mother_phone agar
 * pencocokan pengirim WA masuk tidak bergantung format input register.
 */
export function normalizePhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let digits = raw.replace(/\D/g, "");
  if (!digits) return null;
  if (digits.startsWith("0")) digits = "62" + digits.slice(1);
  else if (digits.startsWith("8")) digits = "62" + digits;
  return /^62\d{8,13}$/.test(digits) ? digits : null;
}

/** JID Baileys "62812...:12@s.whatsapp.net" → nomor kanonik. */
export function jidToPhone(jid: string | null | undefined): string | null {
  if (!jid) return null;
  const userPart = jid.split("@")[0].split(":")[0];
  return normalizePhone(userPart);
}

/** Mask nomor untuk log/tampilan: 4 digit terakhir saja, nomor penuh tidak pernah masuk log. */
export function maskPhone(phone: string | null | undefined): string {
  return phone ? `•••${phone.slice(-4)}` : "tanpa-nomor";
}

/** Nomor kanonik → JID Baileys. */
export function phoneToJid(phone: string): string {
  return `${phone}@s.whatsapp.net`;
}
