import type { ScanFlag } from "@shared/types";
import type { AgentToolDataset } from "@server/modules/agent/domain/agentTools/definitions";
import { scanTriage } from "@server/modules/agent/domain/agentTools/scanning";

/**
 * Tool draf pengingat: model hanya memilih satu `child_alias` kanonis dan
 * opsional jenis alasan tindak lanjut. Teks draf seluruhnya disusun server
 * dari data terstruktur hasil scan, tanpa nama anak/ibu, NIK, nomor telepon,
 * diagnosis, atau janji layanan. Murni domain tanpa DB: tidak ada efek samping
 * kirim, hasil selalu menunggu persetujuan bidan.
 */
export const FOLLOW_UP_REASONS = [
  "TINDAK_LANJUT_UMUM",
  "TIDAK_DITIMBANG",
  "BERAT_TIDAK_NAIK",
  "IMUNISASI",
] as const;

export type FollowUpReason = (typeof FOLLOW_UP_REASONS)[number];

export const FOLLOW_UP_REASON_LABELS: Record<FollowUpReason, string> = {
  TINDAK_LANJUT_UMUM: "Pengingat layanan umum",
  TIDAK_DITIMBANG: "Penimbangan belum tercatat",
  BERAT_TIDAK_NAIK: "Verifikasi hasil timbang",
  IMUNISASI: "Imunisasi sesuai jadwal",
};

/**
 * Kode flag kanonis yang boleh dibahas dalam pesan ke ibu. Penanda BGM
 * sengaja tidak masuk: itu perlu tinjauan bidan, bukan kesimpulan otomatis.
 */
const REASON_CODES: Record<FollowUpReason, string[]> = {
  TINDAK_LANJUT_UMUM: [
    "ABSENT_CURRENT",
    "ABSENT_STREAK",
    "WEIGHT_NOT_UP",
    "IMMUNIZATION_MISSED",
    "IMMUNIZATION_DUE",
    "HEIGHT_NOT_MEASURED",
    "AGE_UNDER_12MO",
  ],
  TIDAK_DITIMBANG: ["ABSENT_CURRENT", "ABSENT_STREAK"],
  BERAT_TIDAK_NAIK: ["WEIGHT_NOT_UP"],
  IMUNISASI: ["IMMUNIZATION_MISSED", "IMMUNIZATION_DUE"],
};

const CODE_PHRASE: Record<string, string> = {
  ABSENT_CURRENT: "Penimbangan pada bulan ini belum tercatat",
  ABSENT_STREAK: "Penimbangan pada beberapa bulan terakhir belum tercatat",
  WEIGHT_NOT_UP: "Hasil timbang terakhir perlu diverifikasi saat layanan",
  IMMUNIZATION_MISSED: "Imunisasi sesuai catatan sumber belum tercatat",
  IMMUNIZATION_DUE: "Imunisasi jatuh tempo menurut catatan sumber",
  HEIGHT_NOT_MEASURED: "Pengukuran tinggi badan belum tercatat",
  AGE_UNDER_12MO:
    "Balita usia di bawah 12 bulan perlu pemantauan layanan rutin",
};

export type ReminderRejectionCode =
  | "INVALID_ALIAS"
  | "UNKNOWN_ALIAS"
  | "NEEDS_VERIFICATION"
  | "NOT_FLAGGED"
  | "BGM_ONLY"
  | "INVALID_REASON"
  | "REASON_NOT_FOUND";

const REJECTION_REASON: Record<ReminderRejectionCode, string> = {
  INVALID_ALIAS: "Argumen child_alias harus berupa kode register berupa teks.",
  UNKNOWN_ALIAS: "Alias tidak ditemukan di register posyandu ini.",
  NEEDS_VERIFICATION:
    "Data register perlu diverifikasi bidan lebih dulu; pengingat otomatis belum disusun.",
  NOT_FLAGGED: "Anak tidak terflag pada scan kanonis untuk periode ini.",
  BGM_ONLY:
    "Hanya penanda BGM dari sumber, ditangani sebagai kandidat review bidan, bukan pengingat otomatis.",
  INVALID_REASON: "Jenis alasan tindak lanjut tidak dikenal.",
  REASON_NOT_FOUND:
    "Jenis alasan tindak lanjut tidak cocok dengan catatan kanonis anak ini.",
};

export interface ReminderDraft {
  period: string;
  child_alias: string;
  follow_up_reason: FollowUpReason;
  follow_up_reason_label: string;
  draft_body: string;
  codes: string[];
  status: "PENDING_MIDWIFE_APPROVAL";
  notes: string[];
}

export interface ReminderDraftRejection {
  code: ReminderRejectionCode;
  reason: string;
}

export type ReminderDraftResult =
  | { ok: true; draft: ReminderDraft }
  | { ok: false; rejection: ReminderDraftRejection };

function phraseForCode(
  ds: AgentToolDataset,
  code: string,
  childId: string,
): string {
  const base = CODE_PHRASE[code];
  if (code === "IMMUNIZATION_MISSED" || code === "IMMUNIZATION_DUE") {
    const antigens = [
      ...new Set(
        ds.immunizations
          .filter(
            (im) =>
              im.child_id === childId &&
              (code === "IMMUNIZATION_MISSED"
                ? im.dose_status === "MISSED"
                : im.dose_status === "DUE"),
          )
          .map((im) => im.antigen),
      ),
    ];
    if (antigens.length > 0) {
      return code === "IMMUNIZATION_MISSED"
        ? `Imunisasi ${antigens.join(", ")} belum tercatat sesuai catatan sumber`
        : `Imunisasi ${antigens.join(", ")} jatuh tempo menurut catatan sumber`;
    }
  }
  return base;
}

/** Susun teks pengingat dari kode flag kanonis, tanpa data bebas maupun PII. */
export function composeReminderBody(
  ds: AgentToolDataset,
  period: string,
  codes: string[],
  followUpReason: FollowUpReason,
  childId: string,
): string {
  const selected = REASON_CODES[followUpReason].filter((c) =>
    codes.includes(c),
  );
  const points = selected.map((c) => phraseForCode(ds, c, childId));
  return [
    `Assalamu'alaikum Ibu, pengingat layanan balita dari Posyandu untuk periode ${period}.`,
    `Catatan dari register yang perlu Ibu periksa bersama bidan atau kader: ${points.join("; ")}.`,
    "Silakan hubungi bidan atau kader posyandu setempat untuk informasi layanan.",
    "Terima kasih.",
  ].join(" ");
}

/** Bangun draf dari flag kanonis — dipakai tool LLM dan jalur fallback. */
export function composeCanonicalDraft(
  ds: AgentToolDataset,
  flag: ScanFlag,
  period: string,
  followUpReason: FollowUpReason = "TINDAK_LANJUT_UMUM",
): ReminderDraft {
  const notes: string[] = [];
  if (flag.codes.includes("SOURCE_MARKER_BGM")) {
    notes.push(
      "Penanda dari sumber memerlukan tinjauan bidan; tidak dimasukkan ke teks pengingat ibu.",
    );
  }
  notes.push(
    "Draf menunggu persetujuan bidan; belum ada pesan terkirim ke ibu.",
  );
  return {
    period,
    child_alias: flag.child_alias,
    follow_up_reason: followUpReason,
    follow_up_reason_label: FOLLOW_UP_REASON_LABELS[followUpReason],
    draft_body: composeReminderBody(
      ds,
      period,
      flag.codes,
      followUpReason,
      flag.child_id,
    ),
    codes: [...flag.codes],
    status: "PENDING_MIDWIFE_APPROVAL",
    notes,
  };
}

function rejected(code: ReminderRejectionCode): ReminderDraftResult {
  return { ok: false, rejection: { code, reason: REJECTION_REASON[code] } };
}

/**
 * Validasi permintaan model terhadap scan kanonis periode run. Alias
 * karangan, perlu verifikasi data, tidak terflag, BGM saja, atau jenis alasan
 * yang tidak cocok ditolak; teks draf tidak pernah memakai masukan bebas dari model.
 */
export function draftReminderMessage(
  ds: AgentToolDataset,
  args: Record<string, unknown>,
  period: string,
): ReminderDraftResult {
  const rawAlias = args.child_alias;
  if (typeof rawAlias !== "string" || rawAlias.trim() === "") {
    return rejected("INVALID_ALIAS");
  }
  const rawReason = args.follow_up_reason;
  let followUpReason: FollowUpReason = "TINDAK_LANJUT_UMUM";
  if (rawReason !== undefined && rawReason !== null) {
    if (
      typeof rawReason !== "string" ||
      !FOLLOW_UP_REASONS.includes(rawReason as FollowUpReason)
    ) {
      return rejected("INVALID_REASON");
    }
    followUpReason = rawReason as FollowUpReason;
  }

  const triage = scanTriage(ds, period);
  const flagByChild = new Map(
    triage.needs_visit_flags.map((f) => [f.child_id, f]),
  );
  const verificationIds = new Set(
    triage.needs_verification_items.map((v) => v.child_id),
  );
  const child = ds.children.find(
    (c) => c.child_alias.trim().toLowerCase() === rawAlias.trim().toLowerCase(),
  );
  if (!child) return rejected("UNKNOWN_ALIAS");
  if (verificationIds.has(child.id)) return rejected("NEEDS_VERIFICATION");
  const flag = flagByChild.get(child.id);
  if (!flag) return rejected("NOT_FLAGGED");
  if (flag.codes.every((c) => c === "SOURCE_MARKER_BGM")) {
    return rejected("BGM_ONLY");
  }
  const matchingCodes = REASON_CODES[followUpReason].filter((c) =>
    flag.codes.includes(c),
  );
  if (matchingCodes.length === 0 && followUpReason !== "TINDAK_LANJUT_UMUM") {
    return rejected("REASON_NOT_FOUND");
  }

  const draft = composeCanonicalDraft(ds, flag, period, followUpReason);
  if (typeof args.period === "string" && args.period !== period) {
    draft.notes.unshift(`Periode dikunci server ke ${period}.`);
  }
  return { ok: true, draft };
}
