import { describe, expect, test } from "bun:test";
import { extractInboundWhatsAppMessage } from "@server/adapters/baileys/messages";
import {
  isVoiceNoteWithinLimits,
  parseBaileysFileLength,
  VOICE_NOTE_MAX_BYTES,
  VOICE_NOTE_MAX_SECONDS,
} from "@server/modules/messages/domain/voiceNote";

/** UNIDA-514: metadata voice note dicek sebelum unduh/STT. */
function voiceMessage(seconds: number, fileLength: unknown) {
  return {
    key: { remoteJid: "6281200000000@s.whatsapp.net", id: "msg-1" },
    message: {
      audioMessage: { seconds, fileLength, mimetype: "audio/ogg" },
    },
  };
}

describe("voice note limits (UNIDA-514)", () => {
  test("durasi/ukuran melebihi batas ditandai oversized saat extract", () => {
    const long = extractInboundWhatsAppMessage(
      voiceMessage(VOICE_NOTE_MAX_SECONDS + 1, 1000),
    );
    expect(long?.audio?.oversized).toBe(true);
    const big = extractInboundWhatsAppMessage(
      voiceMessage(10, VOICE_NOTE_MAX_BYTES + 1),
    );
    expect(big?.audio?.oversized).toBe(true);
    const ok = extractInboundWhatsAppMessage(voiceMessage(30, 200_000));
    expect(ok?.audio?.oversized).toBe(false);
    expect(ok?.audio?.seconds).toBe(30);
    expect(ok?.audio?.fileLength).toBe(200_000);
  });

  test("fileLength Long/string terparse", () => {
    expect(parseBaileysFileLength({ low: 1000, high: 1 })).toBe(2 ** 32 + 1000);
    expect(parseBaileysFileLength("12345")).toBe(12345);
    expect(parseBaileysFileLength(undefined)).toBeNull();
  });

  test("byteLength hasil unduhan juga dibatasi sebelum STT", () => {
    expect(
      isVoiceNoteWithinLimits({ byteLength: VOICE_NOTE_MAX_BYTES + 1 }),
    ).toBe(false);
    expect(isVoiceNoteWithinLimits({ byteLength: 1000 })).toBe(true);
  });
});
