import type { OutcomeCode } from "@shared/types";
import type { ReasonFlagLike } from "@shared/agentContext";

/**
 * Draf pesan tindak lanjut WhatsApp per hasil kunjungan kader — disiapkan
 * agen dari data terstruktur, diperiksa bidan sebelum dikirim (tidak ada
 * pesan keluar tanpa review bidan). Murni & bersama client/server.
 */
export interface FollowUpDraftInput {
  outcomeCode: OutcomeCode;
  motherName?: string | null;
  childName?: string | null;
  posyanduName?: string | null;
  reasonFlags?: ReasonFlagLike[];
}

function firstName(name?: string | null): string {
  const cleaned = (name ?? "").trim();
  return cleaned ? cleaned.split(/\s+/)[0] : "";
}

function missedAntigens(flags?: ReasonFlagLike[]): string | null {
  const f = (flags ?? []).find(
    (x) => x.code === "IMMUNIZATION_MISSED" || x.code === "IMMUNIZATION_DUE",
  );
  if (!f?.detail) return null;
  const tail = f.detail.split(":").pop()?.trim();
  return tail && tail !== f.code ? tail : null;
}

export function draftFollowUpMessage(input: FollowUpDraftInput): string {
  const mother = firstName(input.motherName);
  const child = firstName(input.childName);
  const posyanduName = input.posyanduName?.trim() ?? "";
  // Nama tersimpan bisa sudah berawalan "Posyandu " (mis. "Posyandu Melati") —
  // jangan digandakan menjadi "dari Posyandu Posyandu Melati".
  const from = posyanduName
    ? /^posyandu\b/i.test(posyanduName)
      ? `dari ${posyanduName}`
      : `dari Posyandu ${posyanduName}`
    : "dari kader Posyandu";
  const greet = `Assalamu'alaikum${mother ? ` Ibu ${mother}` : ""}, saya ${from}.`;
  const childRef = child ? ` ${child}` : " anak Ibu";

  switch (input.outcomeCode) {
    case "VISITED_BRING_CHILD":
      return `${greet} Terima kasih, Ibu sudah berkenan dikunjungi. Ditunggu kehadirannya bersama${childRef} di Posyandu pada hari buka berikutnya — jangan lupa membawa Buku KIA. Salam sehat selalu.`;
    case "VISITED_IMMUNIZATION_SCHEDULE": {
      const antigens = missedAntigens(input.reasonFlags);
      return `${greet} Sesuai kunjungan kader kami, imunisasi${childRef} perlu dilengkapi${antigens ? ` (${antigens})` : ""}. Silakan datang ke Posyandu/pustu pada jadwal terdekat, dan bawa Buku KIA anak. Terima kasih atas perhatiannya, Bu.`;
    }
    case "DANGER_SIGN":
      return `${greet} Ibu, terima kasih sudah menerima kunjungan kader kami. Kabar mengenai kondisi${childRef} sudah kami teruskan kepada bidan penanggung jawab, dan bidan akan segera menghubungi Ibu. Bila kondisi anak memburuk, mohon segera bawa ke fasilitas kesehatan terdekat.`;
    case "HOUSE_EMPTY":
      return `${greet} Mohon maaf, kami belum dapat bertemu Ibu hari ini. Kami akan mencoba berkunjung kembali. Bila berkenan, Ibu dapat langsung datang ke Posyandu pada hari buka berikutnya bersama${childRef}.`;
    case "MOVED":
      return `${greet} Terima kasih atas informasinya, Bu. Kami mencatat${childRef} sudah pindah domisili. Bila suatu saat kembali ke wilayah ini, Posyandu tetap terbuka untuk ${childRef}. Salam sehat selalu.`;
    case "REFUSED":
      return `${greet} Tidak apa-apa, Bu — kami menghormati keputusan Ibu. Posyandu tetap terbuka kapan pun Ibu membutuhkan layanan penimbangan dan imunisasi${childRef}. Salam sehat selalu.`;
    case "CHILD_SICK":
      return `${greet} Semoga${childRef} lekas sehat, Bu. Kami akan menjadwalkan ulang kunjungan setelah anak pulih, dan bidan/kader akan menghubungi Ibu kembali.`;
    case "RESCHEDULE_PARENT_CHOICE":
      return `${greet} Baik, Bu — kami jadwalkan ulang kunjungan untuk${childRef} sesuai waktu yang Ibu pilih. Terima kasih sudah memberi kabar. Sampai bertemu.`;
    default:
      return `${greet} Terima kasih atas kunjungan kader kami untuk${childRef}. Bila ada yang perlu ditanyakan, Ibu dapat membalas pesan ini.`;
  }
}

/** Batas pesan tindak lanjut — satu sumber untuk validasi client & server. */
export const FOLLOWUP_MESSAGE_MAX = 1000;

/**
 * Error validasi draf tindak lanjut, atau null bila layak kirim.
 * Aturan sama dengan server (sendFollowUp: wajib isi, maks 1000 karakter
 * setelah trim) supaya bidan tidak kena penolakan server untuk hal yang
 * bisa dicek di form. Server tetap penjaga akhir.
 */
export function validateFollowUpMessage(text: string): string | null {
  const body = text.trim();
  if (!body) return "Pesan tindak lanjut wajib diisi.";
  if (body.length > FOLLOWUP_MESSAGE_MAX)
    return `Pesan terlalu panjang (maksimal ${FOLLOWUP_MESSAGE_MAX} karakter).`;
  return null;
}
