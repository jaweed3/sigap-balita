/**
 * Pengurai data register dari balasan ibu via WhatsApp (domain murni).
 *
 * Ibu mengirim data dalam satu pesan — mengetik format berlabel
 * ("Nama ibu: ... Anak: ... Lahir: ...") atau membaca format itu sebagai
 * voice note (transkrip STT masuk sebagai teks yang sama). Parser hanya
 * mengekstrak field yang dikenali; field yang tidak jelas tidak ditebak.
 * Hasilnya SELALU diklarifikasi ulang ke ibu (balas ya/salah) sebelum
 * disimpan — lihat ParentReplyService.
 */

export interface RegisterDraft {
  motherName?: string;
  childName?: string;
  dateOfBirth?: string;
  ageText?: string;
  /** Jenis kelamin anak: L = laki-laki, P = perempuan (wajib untuk record baru). */
  sex?: "L" | "P";
  rtRw?: string;
}

/** "perempuan"/"wanita" → P; "laki-laki"/"lelaki"/"pria" (beserta singkatan L/P) → L. */
export function normalizeSex(raw: unknown): "L" | "P" | null {
  if (typeof raw !== "string") return null;
  const s = raw.trim().toLowerCase();
  if (/^(p|perempuan|wanita|putri)$/.test(s)) return "P";
  if (/^(l|laki-laki|lelaki|pria|putra)$/.test(s)) return "L";
  return null;
}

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

function pad2(n: number): string {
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

const TITLE_TOKENS = new Set([
  "jenderal",
  "jendral",
  "presiden",
  "menteri",
  "gubernur",
  "bupati",
  "walikota",
  "profesor",
  "doktor",
  "insinyur",
  "kolonel",
  "mayor",
  "kapten",
  "letnan",
  "sersan",
  "komandan",
]);

/** Nama tokoh publik Indonesia — jelas bukan nama ibu/balita di register posyandu. */
const FAMOUS_NAMES = new Set([
  "prabowo subianto",
  "joko widodo",
  "megawati soekarnoputri",
  "susilo bambang yudhoyono",
  "abdul haris nasution",
  "jenderal nasution",
  "jendral nasution",
  "soekarno",
  "soeharto",
  "suharto",
  "bacharuddin jusuf habibie",
  "abdurrahman wahid",
  "anies baswedan",
  "ganjar pranowo",
  "gibran rakabuming raka",
  "ahmad yani",
  "sudirman",
  "gatot subroto",
]);

/**
 * Nama masuk akal untuk register balita: hanya huruf/spasi/tanda baca nama,
 * tanpa token gelar/pangkat, dan bukan nama tokoh publik yang jelas-jelas
 * contoh uji/khayalan (mis. "Prabowo Subianto", "Ibu Jenderal Nasution").
 */
export function isPlausibleName(name: unknown): name is string {
  if (typeof name !== "string") return false;
  const n = name.trim().replace(/\s+/g, " ");
  if (n.length < 2 || n.length > 40) return false;
  if (!/^[A-Za-z][A-Za-z .'-]*$/.test(n)) return false;
  const lower = n.toLowerCase();
  if (FAMOUS_NAMES.has(lower)) return false;
  if (
    lower
      .split(/[\s.]+/)
      .filter(Boolean)
      .some((t) => TITLE_TOKENS.has(t))
  )
    return false;
  return true;
}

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

function cleanName(raw: string): string | null {
  const cleaned = raw
    .split(/[,;]/)[0]
    .replace(
      /\b(anak|umur|usia|lahir|tanggal|rt|rw|kelamin|jenis|perempuan|laki-laki|laki)\b.*$/i,
      "",
    )
    .trim()
    .replace(/^nya\s+/i, "")
    .replace(/^ibu\s+/i, "")
    .replace(/\s+/g, " ")
    .slice(0, 40)
    .trim();
  if (!cleaned || cleaned.length < 2) return null;
  if (!/[a-zA-Z]/.test(cleaned)) return null;
  return isPlausibleName(cleaned) ? cleaned : null;
}

/** Buang prefiks tutur ("nya Ibu …", "Ibu …") dari nama hasil uraian mana pun. */
function stripNamePrefixes(v: string): string {
  return v
    .trim()
    .replace(/^nya\s+/i, "")
    .replace(/^ibu\s+/i, "")
    .trim()
    .replace(/\s+/g, " ");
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

/**
 * Cukup untuk memulai klarifikasi: nama ibu DAN (nama anak atau tanggal
 * lahir/umur). Syarat dua field mencegah teks bebas biasa ke bidan
 * terpotong menjadi alur data register.
 */
export function hasEnoughRegisterData(draft: RegisterDraft): boolean {
  return Boolean(
    draft.motherName && (draft.childName || draft.dateOfBirth || draft.ageText),
  );
}

export type NewRegisterField =
  "motherName" | "childName" | "dateOfBirth" | "sex" | "rtRw";

/**
 * Field yang masih kurang untuk membuat record anak BARU dari WA.
 * Lebih ketat dari hasEnoughRegisterData: record baru wajib punya nama ibu,
 * nama anak, tanggal lahir nyata (umur saja tidak cukup akurat untuk register),
 * jenis kelamin, dan RT/RW — persis kolom NOT NULL di tabel children.
 */
export function missingNewRegisterFields(
  draft: RegisterDraft,
): NewRegisterField[] {
  const missing: NewRegisterField[] = [];
  if (!draft.motherName) missing.push("motherName");
  if (!draft.childName) missing.push("childName");
  if (!draft.dateOfBirth) missing.push("dateOfBirth");
  if (!draft.sex) missing.push("sex");
  if (!draft.rtRw) missing.push("rtRw");
  return missing;
}

export function isCompleteNewRegisterDraft(draft: RegisterDraft): boolean {
  return missingNewRegisterFields(draft).length === 0;
}

/**
 * Payload `draft_json` sesi WA per tahap state machine register.
 * Satu tempat bentuknya — pemanggil tidak merakit JSON tahap per cabang.
 * Invariant: tahap "invited" hanya penanda sesi aktif (bukan draf);
 * "confirm" menunggu ya/tidak; "submitted" hanya pendaftaran baru
 * terkonfirmasi yang menunggu bidan membuka form.
 */
export type RegisterDraftStage = "invited" | "confirm" | "submitted";

export interface RegisterDraftPayload extends RegisterDraft {
  stage: RegisterDraftStage;
  invitedAt: string;
  newRegistration?: boolean;
  submittedAt?: string;
  via?: "voice" | "text";
}

export function inviteDraftPayload(
  now: string,
  opts: { newRegistration?: boolean; motherName?: string } = {},
): RegisterDraftPayload {
  return {
    stage: "invited",
    invitedAt: now,
    ...(opts.newRegistration ? { newRegistration: true } : {}),
    ...(opts.motherName ? { motherName: opts.motherName } : {}),
  };
}

export function confirmDraftPayload(
  draft: RegisterDraft,
  now: string,
  opts: { newRegistration?: boolean } = {},
): RegisterDraftPayload {
  return {
    ...draft,
    stage: "confirm",
    invitedAt: now,
    ...(opts.newRegistration ? { newRegistration: true } : {}),
  };
}

export function submittedNewRegistrationPayload(
  draft: RegisterDraft,
  now: string,
  via: "voice" | "text",
): RegisterDraftPayload {
  return {
    ...draft,
    stage: "submitted",
    invitedAt: now,
    newRegistration: true,
    submittedAt: now,
    via,
  };
}

/** Ya/Tidak tegas untuk jawaban klarifikasi bot (teks pendek saja). */
export function confirmationAnswer(text: string): "yes" | "no" | null {
  const t = text
    .trim()
    .toLowerCase()
    .replace(/[.!]+$/, "")
    .replace(/\s*,\s*/g, " ");
  if (
    /^(ya|iya|yeah|yes|ok|oke|betul|benar|setuju|iya benar|ya benar|betul bu|benar bu)$/.test(
      t,
    )
  )
    return "yes";
  if (
    /^(salah|bukan|tidak|nggak|enggak|tidak benar|salah bu|bukan bu)$/.test(t)
  )
    return "no";
  return null;
}
