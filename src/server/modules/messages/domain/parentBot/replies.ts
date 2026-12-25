import type { ParentReplyIntent } from "@server/modules/messages/domain/parentReply";
import type { MotherBotContext } from "@server/modules/messages/domain/parentBot/context";
import {
  HELP_MENU,
  bu,
  motherChildName,
} from "@server/modules/messages/domain/parentBot/context";
import { immunizationText } from "@server/modules/messages/domain/parentBot/immunizations";
import {
  IMPLAUSIBLE_MEASUREMENT_TEXT,
  latestWeightIsPresentable,
  measurementDetailText,
  statusText,
  thisMonthText,
} from "@server/modules/messages/domain/parentBot/measurements";

export function buildMotherReply(
  intent: ParentReplyIntent,
  ctx: MotherBotContext,
): { templateCode: string; text: string } {
  const name = bu(ctx);
  switch (intent) {
    case "VISIT_OK":
      return {
        templateCode: "PARENT_REPLY_VISIT_OK",
        text: `Terima kasih ${name}, kunjungan kader untuk ${motherChildName(ctx)} sudah dikonfirmasi${ctx.kaderName ? ` oleh ${ctx.kaderName}` : ""}. Kader akan datang sesuai jadwal kunjungan. Balas pesan ini bila perlu jadwal ulang.`,
      };
    case "POSYANDU_OK":
      return {
        templateCode: "PARENT_REPLY_POSYANDU_OK",
        text: `Baik ${name}, sampai jumpa di posyandu untuk ${motherChildName(ctx)}. Jangan lupa membawa Buku KIA ya.`,
      };
    case "RESCHEDULE":
      return {
        templateCode: "PARENT_REPLY_RESCHEDULE",
        text: `Baik ${name}, kunjungan untuk ${motherChildName(ctx)} kami jadwalkan ulang. Kader akan menghubungi Ibu untuk menentukan waktu yang pas. Terima kasih sudah memberi tahu.`,
      };
    case "DANGER_SIGN":
      return {
        templateCode: "PARENT_REPLY_DANGER",
        text: `${name}, segera bawa ${motherChildName(ctx)} ke puskesmas atau IGD terdekat, atau hubungi Bidan ${ctx.bidanName ?? "kami"} sekarang juga. Kami sudah meneruskan pesan Ibu ke Bidan untuk ditindaklanjuti.`,
      };
    case "CHECK_IMMUNIZATION":
      return {
        templateCode: "PARENT_REPLY_IMMUNIZATION",
        text: immunizationText(ctx),
      };
    case "CHECK_WEIGHT": {
      if (ctx.latestWeightKg == null) {
        return {
          templateCode: "PARENT_REPLY_WEIGHT",
          text: `Belum ada catatan timbang untuk ${motherChildName(ctx)}. Silakan datang ke posyandu pada jadwal berikutnya untuk ditimbang ya.`,
        };
      }
      if (!latestWeightIsPresentable(ctx)) {
        return {
          templateCode: "PARENT_REPLY_WEIGHT",
          text: `Catatan timbang terakhir ${motherChildName(ctx)} ${IMPLAUSIBLE_MEASUREMENT_TEXT}. Silakan verifikasi ke bidan di posyandu/pustu ya.`,
        };
      }
      const month = thisMonthText(ctx);
      return {
        templateCode: "PARENT_REPLY_WEIGHT",
        text: `Penimbangan terakhir ${motherChildName(ctx)}: ${measurementDetailText(ctx)}.${month ? ` ${month}` : ""} Tetap semangat, jangan lewatkan posyandu bulan depan ya.`,
      };
    }
    case "CHECK_STATUS":
      return {
        templateCode: "PARENT_REPLY_STATUS",
        text: statusText(ctx),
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

/** Prompt memilih balita bila satu nomor terdaftar untuk lebih dari satu anak. Isi daftar adalah nama anak ibu sendiri. */
export function buildSelectChildReply(input: {
  motherName: string | null;
  childNames: string[];
}): { templateCode: string; text: string } {
  const name = input.motherName?.trim()
    ? `Bu ${input.motherName.trim()}`
    : "Bu";
  const list = input.childNames.map((a, i) => `${i + 1}. ${a}`).join("\n");
  return {
    templateCode: "PARENT_REPLY_SELECT_CHILD",
    text: `${name}, nomor ini terdaftar untuk ${input.childNames.length} anak:\n${list}\nBalas nomornya ya Bu, untuk melanjutkan.`,
  };
}

/** Fail-closed bila nomor pengirim terikat ke lebih dari satu ibu/posyandu: tanpa nama/data anak siapa pun. */
export function buildIdentityAmbiguousReply(posyanduName?: string | null): {
  templateCode: string;
  text: string;
} {
  return {
    templateCode: "PARENT_REPLY_IDENTITY_AMBIGUOUS",
    text: `Maaf Bu, nomor ini terdaftar untuk lebih dari satu data ibu/balita sehingga saya tidak bisa menampilkan data. Silakan hubungi kader/bidan ${posyanduName?.trim() ? `${posyanduName.trim()} ` : ""}setempat untuk memastikan nomor Ibu ya.`,
  };
}

/** Sekali saja saat batas tanya data tercapai; pesan pull berikutnya di jendela yang sama tidak dibalas bot. */
export function buildPullLimitReply(input: {
  motherName?: string | null;
  posyanduName?: string | null;
}): { templateCode: string; text: string } {
  const name = input.motherName?.trim()
    ? `Bu ${input.motherName.trim()}`
    : "Bu";
  return {
    templateCode: "PARENT_REPLY_LIMIT",
    text: `${name}, maaf batas tanya otomatis sudah tercapai (3 pertanyaan data / 24 jam). Untuk pertanyaan lanjutan, silakan datang ke posyandu/pustu atau hubungi bidan/kader. Bila ada tanda bahaya, segera ke puskesmas/IGD terdekat.`,
  };
}
