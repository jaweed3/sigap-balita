/**
 * Teks alur pendataan register via WhatsApp: undangan, klarifikasi,
 * voice note, dan penanda tidak terdaftar untuk balasan bot ibu.
 */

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
  lines.push(
    "Balas *ya* (atau *1*) bila sudah benar, atau *salah* (atau *2*) untuk mengirim ulang.",
  );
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

/** Voice note di luar undangan pendataan aktif — jangan diam; arahkan ke teks/undangan. */
export function buildVoiceNoInviteText(posyanduName?: string | null): {
  templateCode: string;
  text: string;
} {
  return {
    templateCode: "REGISTER_VOICE_NO_INVITE",
    text:
      `Maaf Bu, voice note hanya bisa kami proses saat Bidan sedang meminta data lewat undangan pendataan. ` +
      `Boleh ketik pesannya ya Bu, atau hubungi kader/Bidan ${posyanduName ?? "kami"} untuk undangan pendataan.`,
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
