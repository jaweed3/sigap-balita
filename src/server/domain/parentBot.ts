/**
 * Perakit balasan bot WhatsApp untuk ibu (domain murni — tanpa DB/IO).
 *
 * Bot hanya menjawab dari data posyandu yang diberikan pemanggil
 * (status imunisasi, hasil timbang, jadwal) dan dari template tetap.
 * Di luar itu intent UNKNOWN diteruskan ke bidan/kader manusia —
 * bot tidak mengarang dan tidak memberi nasihat klinis. Satu-satunya
 * arahan mendesak adalah rujukan segera ke puskesmas/IGD pada tanda
 * bahaya, dan itu pun sambil meneruskan laporan ke bidan.
 */
import type { ParentReplyIntent } from "./parentReply";

export interface MotherBotImmunization {
  antigen: string;
  dose_status: string; // GIVEN | DUE | MISSED
  due_date: string | null;
}

export interface MotherBotContext {
  motherName: string | null;
  childAlias: string;
  kaderName?: string | null;
  bidanName?: string | null;
  posyanduName?: string | null;
  /** Label jadwal dari konfigurasi posyandu, bila diatur bidan. */
  scheduleLabel?: string | null;
  latestWeightKg?: number | null;
  latestMeasuredDate?: string | null;
  immunizations?: MotherBotImmunization[];
}

const HELP_MENU =
  "Saya bisa membantu:\n" +
  "• Balas 1 — setuju dikunjungi kader di rumah\n" +
  "• Balas 2 — akan datang ke posyandu/pustu\n" +
  '• Tulis "imunisasi" — cek imunisasi anak Ibu\n' +
  '• Tulis "berat anak" — cek hasil timbang terakhir\n' +
  '• Tulis "jadwal posyandu" — jadwal posyandu bulan ini\n' +
  "• Tulis alasan bila perlu jadwal ulang\n" +
  "Untuk darurat, segera ke puskesmas/IGD terdekat.";

function bu(ctx: MotherBotContext): string {
  return ctx.motherName?.trim() ? `Bu ${ctx.motherName.trim()}` : "Bu";
}

function immunizationText(ctx: MotherBotContext): string {
  const list = ctx.immunizations ?? [];
  const given = list.filter((i) => i.dose_status === "GIVEN").length;
  const due = list
    .filter((i) => i.dose_status === "DUE")
    .sort((a, b) =>
      String(a.due_date ?? "").localeCompare(String(b.due_date ?? "")),
    );
  const missed = list.filter((i) => i.dose_status === "MISSED");
  const lines: string[] = [
    `Imunisasi ${ctx.childAlias}: ${given} sudah diberikan.`,
  ];
  if (due.length > 0) {
    lines.push("Berikutnya:");
    for (const d of due.slice(0, 3)) {
      lines.push(
        `• ${d.antigen}${d.due_date ? ` — jatuh tempo ${d.due_date}` : ""}`,
      );
    }
  }
  if (missed.length > 0) {
    lines.push(
      `Terlewat: ${missed.map((m) => m.antigen).join(", ")}. Bawa Buku KIA saat ke posyandu/pustu untuk dilengkapi ya.`,
    );
  }
  if (due.length === 0 && missed.length === 0) {
    lines.push(
      "Tidak ada imunisasi yang tertunda. Tetap datang ke posyandu untuk penimbangan ya.",
    );
  }
  return lines.join("\n");
}

export function buildMotherReply(
  intent: ParentReplyIntent,
  ctx: MotherBotContext,
): { templateCode: string; text: string } {
  const name = bu(ctx);
  switch (intent) {
    case "VISIT_OK":
      return {
        templateCode: "PARENT_REPLY_VISIT_OK",
        text: `Terima kasih ${name}, kunjungan kader untuk ${ctx.childAlias} sudah dikonfirmasi${ctx.kaderName ? ` oleh ${ctx.kaderName}` : ""}. Kader akan datang sesuai jadwal kunjungan. Balas pesan ini bila perlu jadwal ulang.`,
      };
    case "POSYANDU_OK":
      return {
        templateCode: "PARENT_REPLY_POSYANDU_OK",
        text: `Baik ${name}, sampai jumpa di posyandu untuk ${ctx.childAlias}. Jangan lupa membawa Buku KIA ya.`,
      };
    case "RESCHEDULE":
      return {
        templateCode: "PARENT_REPLY_RESCHEDULE",
        text: `Baik ${name}, kunjungan untuk ${ctx.childAlias} kami jadwalkan ulang. Kader akan menghubungi Ibu untuk menentukan waktu yang pas. Terima kasih sudah memberi tahu.`,
      };
    case "DANGER_SIGN":
      return {
        templateCode: "PARENT_REPLY_DANGER",
        text: `${name}, segera bawa ${ctx.childAlias} ke puskesmas atau IGD terdekat, atau hubungi Bidan ${ctx.bidanName ?? "kami"} sekarang juga. Kami sudah meneruskan pesan Ibu ke Bidan untuk ditindaklanjuti.`,
      };
    case "CHECK_IMMUNIZATION":
      return {
        templateCode: "PARENT_REPLY_IMMUNIZATION",
        text: immunizationText(ctx),
      };
    case "CHECK_WEIGHT":
      return {
        templateCode: "PARENT_REPLY_WEIGHT",
        text:
          ctx.latestWeightKg != null
            ? `Penimbangan terakhir ${ctx.childAlias}: ${ctx.latestWeightKg} kg${ctx.latestMeasuredDate ? ` pada ${ctx.latestMeasuredDate}` : ""}. Tetap semangat, jangan lewatkan posyandu bulan depan ya.`
            : `Belum ada catatan timbang untuk ${ctx.childAlias}. Silakan datang ke posyandu pada jadwal berikutnya untuk ditimbang ya.`,
      };
    case "CHECK_SCHEDULE":
      return {
        templateCode: "PARENT_REPLY_SCHEDULE",
        text: ctx.scheduleLabel
          ? `Jadwal ${ctx.posyanduName ?? "Posyandu"}: ${ctx.scheduleLabel}. Jangan lupa Buku KIA ya ${name}.`
          : `${ctx.posyanduName ?? "Posyandu kami"} melayani penimbangan dan imunisasi tiap bulan. Jadwal pasti bulan ini akan diinformasikan kader/bidan lewat pesan ini ya ${name}.`,
      };
    case "GREETING":
      return {
        templateCode: "PARENT_REPLY_GREETING",
        text: `Halo ${name}, selamat datang. Saya asisten ${ctx.posyanduName ?? "Posyandu kami"}.\n${HELP_MENU}`,
      };
    case "HELP":
      return { templateCode: "PARENT_REPLY_HELP", text: HELP_MENU };
    default:
      return {
        templateCode: "PARENT_REPLY_FORWARDED",
        text: `Terima kasih ${name}, pesan Ibu sudah kami teruskan ke Bidan/Kader dan akan dibalas. Bila ini darurat, segera ke puskesmas/IGD terdekat ya.`,
      };
  }
}

/** Prompt memilih balita bila satu nomor terdaftar untuk lebih dari satu anak. */
export function buildSelectChildReply(input: {
  motherName: string | null;
  childAliases: string[];
}): { templateCode: string; text: string } {
  const name = input.motherName?.trim()
    ? `Bu ${input.motherName.trim()}`
    : "Bu";
  const list = input.childAliases.map((a, i) => `${i + 1}. ${a}`).join("\n");
  return {
    templateCode: "PARENT_REPLY_SELECT_CHILD",
    text: `${name}, nomor ini terdaftar untuk ${input.childAliases.length} anak:\n${list}\nBalas nomornya ya Bu, untuk melanjutkan.`,
  };
}

/** Nomor belum terdaftar sebagai orang tua balita di posyandu ini. */
export function buildNotRegisteredReply(posyanduName?: string | null): {
  templateCode: string;
  text: string;
} {
  return {
    templateCode: "PARENT_REPLY_NOT_REGISTERED",
    text: `Maaf Bu, nomor ini belum terdaftar sebagai orang tua balita di ${posyanduName ?? "Posyandu kami"}. Silakan hubungi kader atau bidan setempat agar nomor Ibu tercatat ya.`,
  };
}

/** Undangan melengkapi data register — dikirim bidan setelah nomor WA ibu dicatat. */
export function buildRegisterInviteText(input: {
  motherName?: string | null;
  posyanduName?: string | null;
}): { templateCode: string; text: string } {
  const name = input.motherName?.trim()
    ? `Bu ${input.motherName.trim()}`
    : "Bu";
  return {
    templateCode: "REGISTER_INVITE",
    text:
      `Halo ${name}, ini ${input.posyanduName ?? "Posyandu kami"}. Boleh bantu lengkapi data berikut ya Bu? Balas pesan ini dengan:\n` +
      `Nama ibu: ...\nNama anak: ...\nTanggal lahir anak: ... (contoh 2025-03-12)\nJenis kelamin anak: ... (Laki-laki/Perempuan)\nRT/RW: ...\n` +
      `Ibu juga bisa kirim voice note saja — datanya akan kami bacakan ulang untuk diklarifikasi sebelum disimpan.`,
  };
}

/** Klarifikasi: bot membacakan data hasil uraian untuk disetujui ibu sebelum disimpan. */
export function buildRegisterConfirmText(draft: {
  motherName?: string;
  childName?: string;
  dateOfBirth?: string;
  ageText?: string;
  sex?: "L" | "P";
  rtRw?: string;
}): { templateCode: string; text: string } {
  const lines = ["Maaf Bu, izin klarifikasi. Apakah data berikut sudah benar?"];
  if (draft.motherName) lines.push(`• Nama ibu: ${draft.motherName}`);
  if (draft.childName) lines.push(`• Nama anak: ${draft.childName}`);
  if (draft.dateOfBirth)
    lines.push(`• Tanggal lahir anak: ${draft.dateOfBirth}`);
  else if (draft.ageText) lines.push(`• Umur anak: ${draft.ageText}`);
  if (draft.sex)
    lines.push(
      `• Jenis kelamin anak: ${draft.sex === "L" ? "Laki-laki" : "Perempuan"}`,
    );
  if (draft.rtRw) lines.push(`• RT/RW: ${draft.rtRw}`);
  lines.push("Balas *ya* bila sudah benar, atau *salah* untuk mengirim ulang.");
  return { templateCode: "REGISTER_CONFIRM", text: lines.join("\n") };
}

/** Ibu menjawab salah pada klarifikasi — minta kirim ulang dari awal. */
export function buildRegisterRetryText(posyanduName?: string | null): {
  templateCode: string;
  text: string;
} {
  return {
    templateCode: "REGISTER_RETRY",
    text:
      `Baik Bu, data sebelumnya kami batalkan. Silakan kirim ulang datanya ya Bu:\n` +
      `Nama ibu: ...\nNama anak: ...\nTanggal lahir anak: ...\nJenis kelamin anak: ... (Laki-laki/Perempuan)\nRT/RW: ...\n` +
      `(${posyanduName ?? "Posyandu kami"})`,
  };
}

/** Nama anak dari draf tidak cocok dengan catatan — minta periksa ulang. */
export function buildRegisterMismatchText(): {
  templateCode: string;
  text: string;
} {
  return {
    templateCode: "REGISTER_MISMATCH",
    text: "Maaf Bu, nama anaknya belum cocok dengan catatan kami. Boleh periksa kembali nama anaknya, lalu kirim datanya sekali lagi ya Bu?",
  };
}

/** Voice note tidak bisa ditranskripsikan (STT tidak tersedia/gagal) — minta ketik. */
export function buildVoiceFallbackText(): {
  templateCode: string;
  text: string;
} {
  return {
    templateCode: "REGISTER_VOICE_FALLBACK",
    text: "Maaf Bu, voice note-nya belum bisa kami dengarkan otomatis. Boleh ketik datanya ya Bu? Nama ibu, nama anak, tanggal lahir anak, jenis kelamin anak, dan RT/RW.",
  };
}

/** Data untuk pendaftaran baru belum lengkap — sebutkan yang kurang, minta kirim ulang lengkap. */
export function buildRegisterIncompleteText(missingLabels: string[]): {
  templateCode: string;
  text: string;
} {
  return {
    templateCode: "REGISTER_INCOMPLETE",
    text:
      `Maaf Bu, datanya belum lengkap ya. Yang belum kami terima: ${missingLabels.join(", ")}.\n` +
      `Boleh kirim ulang semuanya ya Bu? Nama ibu, nama anak, tanggal lahir anak, jenis kelamin anak (Laki-laki/Perempuan), dan RT/RW. Bisa juga lewat voice note.`,
  };
}

/** Data terkonfirmasi ibu dan sudah masuk — bidan menerima lewat dashboard/audit. */
export function buildRegisterThanksText(childName?: string | null): {
  templateCode: string;
  text: string;
} {
  const child = childName?.trim() ? ` untuk ${childName.trim()}` : "";
  return {
    templateCode: "REGISTER_THANKS",
    text: `Terima kasih Bu${child ? `, data${child}` : ""} sudah kami terima dan langsung masuk ke bidan untuk diverifikasi. Sampai jumpa di posyandu ya Bu.`,
  };
}
