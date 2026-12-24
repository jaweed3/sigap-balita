import type { RegisterDraft } from "@server/modules/messages/domain/parentRegister/types";
import { parseIndonesianDate } from "@server/modules/messages/domain/parentRegister/dates";
import {
  normalizeRtRw,
  normalizeSex,
} from "@server/modules/messages/domain/parentRegister/fieldValues";
import {
  cleanName,
  isPlausibleName,
  stripNamePrefixes,
} from "@server/modules/messages/domain/parentRegister/names";

/**
 * Validasi akhir draf register (dipakai jalur manual DAN LLM): field yang
 * tidak masuk akal dibuang, bukan disimpan dan bukan ditebak penggantinya.
 * Balita register berusia < 7 tahun — tanggal lahir 1998 atau umur 30 tahun
 * untuk register balita pasti salah dengar/salah data.
 */
export function sanitizeRegisterDraft(
  draft: RegisterDraft,
  now: Date = new Date(),
): RegisterDraft {
  const out: RegisterDraft = {};
  const mother =
    typeof draft.motherName === "string"
      ? stripNamePrefixes(draft.motherName)
      : "";
  if (isPlausibleName(mother)) out.motherName = mother;
  const child =
    typeof draft.childName === "string"
      ? stripNamePrefixes(draft.childName)
      : "";
  if (isPlausibleName(child)) out.childName = child;
  if (draft.dateOfBirth) {
    const year = Number(draft.dateOfBirth.slice(0, 4));
    const currentYear = now.getFullYear();
    if (year >= currentYear - 6 && year <= currentYear)
      out.dateOfBirth = draft.dateOfBirth;
  }
  if (draft.ageText) {
    const m = draft.ageText.match(/^(\d{1,3})\s*(bulan|tahun)/i);
    if (m) {
      const months =
        m[2].toLowerCase() === "tahun" ? Number(m[1]) * 12 : Number(m[1]);
      if (months <= 72) out.ageText = `${m[1]} ${m[2].toLowerCase()}`;
    }
  }
  const sex = normalizeSex(draft.sex);
  if (sex) out.sex = sex;
  if (draft.rtRw) {
    const rt = normalizeRtRw(draft.rtRw);
    if (rt) out.rtRw = rt;
  }
  return out;
}

export function parseRegisterData(text: string): RegisterDraft {
  const draft: RegisterDraft = {};
  const lines = text.split(/\r?\n/);

  for (const line of lines) {
    const labeled = line.match(
      /^\s*(nama\s+anak|nama(?:\s+(?:ibu|saya))?|anak(?:\s+saya)?|jenis\s+kelamin(?:\s+anak)?|kelamin(?:nya)?|tanggal\s+lahir(?:\s+anak)?|tgl?\s*lahir(?:\s+anak)?|lahir(?:nya)?|umur|usia|rt(?:\s*(?:\/\s*rw|rw))?)\s*[:=\-]?\s*(.+)$/i,
    );
    if (!labeled) continue;
    const label = labeled[1].toLowerCase().replace(/\s+/g, " ");
    const value = labeled[2].trim();
    if (!value) continue;
    if (label.includes("kelamin")) {
      const sex = normalizeSex(value.split(/[\s,;]/)[0]);
      if (sex) draft.sex ??= sex;
    } else if (label.startsWith("nama") && !label.includes("anak")) {
      draft.motherName ??= cleanName(value) ?? undefined;
    } else if (label.includes("lahir")) {
      const token = value.match(
        /\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{4}|\d{1,2}\s+[a-z]+\s+\d{4}/i,
      )?.[0];
      const dob =
        parseIndonesianDate(value) ??
        (token ? parseIndonesianDate(token) : null);
      if (dob) draft.dateOfBirth ??= dob;
    } else if (label.includes("anak")) {
      draft.childName ??= cleanName(value) ?? undefined;
    } else if (label.startsWith("umur") || label.startsWith("usia")) {
      draft.ageText ??= value.slice(0, 30);
    } else if (label.startsWith("rt")) {
      draft.rtRw ??= normalizeRtRw(value) ?? undefined;
    }
  }

  // Bentuk bebas dari voice note: "nama saya Sari, anak saya Aisyah ..."
  const flat = text.replace(/\s+/g, " ");
  if (!draft.motherName) {
    const m =
      flat.match(
        /nama ibu(?:nya)?\s*,?\s*(?:ibu\s+)?([A-Z][A-Za-z]+(?:\s+[A-Z][A-Za-z]+){0,2})/i,
      ) ?? flat.match(/nama saya ([A-Z][A-Za-z .']{1,39})/i);
    if (m) draft.motherName = cleanName(m[1]) ?? undefined;
  }
  if (!draft.childName) {
    const m =
      flat.match(
        /(?:nama anaknya|anaknya|nama anak)\s+(?:itu\s+)?([A-Z][A-Za-z]+(?:\s+[A-Z][A-Za-z]+){0,2})/i,
      ) ?? flat.match(/anak saya ([A-Z][A-Za-z .']{1,39})/i);
    if (m) draft.childName = cleanName(m[1]) ?? undefined;
  }
  if (!draft.dateOfBirth) {
    const m = flat.match(
      /lahir(?:nya)?(?:\s+tanggal)?\s+(\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{4}|\d{1,2}\s+(?:januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember)\s+\d{4})/i,
    );
    if (m) draft.dateOfBirth = parseIndonesianDate(m[1]) ?? undefined;
  }
  if (!draft.ageText) {
    const m = flat.match(
      /\b(?:umur|usia)(?:nya)?\s+(\d{1,3}\s*(?:bulan|tahun))/i,
    );
    if (m) draft.ageText = m[1];
  }
  if (!draft.rtRw) {
    draft.rtRw = normalizeRtRw(flat) ?? undefined;
  }
  if (!draft.sex) {
    // Bentuk bebas: "anaknya perempuan", "jenis kelaminnya laki-laki", "kelamin P".
    const m =
      flat.match(/\b(perempuan|wanita|laki-laki|lelaki|pria)\b/i) ??
      flat.match(/kelamin(?:nya)?\s*(?:adalah\s+)?(l|p)\b/i);
    if (m) draft.sex = normalizeSex(m[1]) ?? undefined;
  }
  return sanitizeRegisterDraft(draft);
}
