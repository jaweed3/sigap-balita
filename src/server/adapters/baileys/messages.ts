import { jidToPhone } from "@server/modules/children/domain/phone";
import {
  isVoiceNoteWithinLimits,
  parseBaileysFileLength,
} from "@server/modules/messages/domain/voiceNote";
import type { InboundWhatsAppMessage } from "@server/ports/notifier";

/**
 * Baileys sering membungkus isi pesan (pesan sementara / sekali lihat),
 * sehingga audioMessage/teks tidak selalu di top-level. Urai wrappernya
 * sampai isi asli ditemukan.
 */
function unwrapMessage(message: any): any {
  let inner = message?.message;
  for (let i = 0; i < 5 && inner; i++) {
    const next =
      inner.ephemeralMessage?.message ??
      inner.viewOnceMessage?.message ??
      inner.viewOnceMessageV2?.message;
    if (!next) break;
    inner = next;
  }
  return inner ?? {};
}

/**
 * Ubah satu entri messages.upsert Baileys menjadi pesan masuk internal.
 * Mengembalikan null untuk pesan yang tidak relevan: pesan sendiri,
 * grup/broadcast/status, teks kosong, atau nomor tidak dikenali.
 * Voice note (audioMessage) diterima dengan body kosong + penanda audio;
 * bytes-nya diisi notifier (punya socket) lewat downloadMediaMessage.
 */
/**
 * JID pengirim sebenarnya: chat WhatsApp modern sering dialamatkan LID
 * (`<id>@lid`) — nomor teleponnya tersedia di `remoteJidAlt`.
 */
export function resolveSenderJid(key: any): string {
  const jid: string = key?.remoteJid ?? "";
  if (
    jid.endsWith("@lid") &&
    typeof key?.remoteJidAlt === "string" &&
    key.remoteJidAlt
  )
    return key.remoteJidAlt;
  return jid;
}

export function extractInboundWhatsAppMessage(
  message: any,
): InboundWhatsAppMessage | null {
  if (message.key?.fromMe) return null;
  const jid: string = resolveSenderJid(message.key);
  if (!jid.endsWith("@s.whatsapp.net")) return null; // lewati grup/broadcast/status/LID tanpa alt
  const fromPhone = jidToPhone(jid);
  if (!fromPhone) return null;
  const messageId = message.key?.id ?? null;
  const msg = unwrapMessage(message);

  const audioMsg = msg.audioMessage;
  if (audioMsg) {
    const seconds =
      typeof audioMsg.seconds === "number" ? audioMsg.seconds : null;
    const fileLength = parseBaileysFileLength(audioMsg.fileLength);
    return {
      fromPhone,
      body: "",
      messageId,
      audio: {
        bytes: new Uint8Array(),
        mimeType:
          typeof audioMsg.mimetype === "string"
            ? audioMsg.mimetype
            : "audio/ogg",
        seconds,
        fileLength,
        // Metadata melebihi batas: adapter tidak mengunduh, service
        // tidak mentranskrip (UNIDA-514).
        oversized: !isVoiceNoteWithinLimits({ seconds, fileLength }),
      },
    };
  }

  const text = msg.conversation ?? msg.extendedTextMessage?.text ?? "";
  if (!text.trim()) return null;
  return { fromPhone, body: String(text), messageId };
}

/** Apakah entri ini chat langsung dari ibu (untuk log diagnostik saat terlewat). */
export function isDirectChatMessage(message: any): boolean {
  const jid: string = resolveSenderJid(message?.key);
  return Boolean(jid.endsWith("@s.whatsapp.net")) && !message?.key?.fromMe;
}

/** Nama jenis isi pesan mentah (diagnostik log ketika pesan terlewat). */
export function inboundMessageKind(message: any): string {
  const keys = Object.keys(unwrapMessage(message) ?? {});
  return keys.length > 0 ? keys.join(",") : "(kosong)";
}
