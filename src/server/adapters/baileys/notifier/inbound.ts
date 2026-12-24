import { loadBaileysModule } from "@server/adapters/baileys/notifier/loader";
import {
  extractInboundWhatsAppMessage,
  inboundMessageKind,
} from "@server/adapters/baileys/messages";
import type { NotifierContext } from "@server/adapters/baileys/notifier/context";
import { hasActiveRegisterInvite } from "@server/modules/messages/service/parentReply/voiceGate";

/** Teruskan balasan masuk (pesan dari ibu/kader) ke handler workflow. */
export async function handleMessagesUpsert(
  ctx: NotifierContext,
  messages: any[],
): Promise<void> {
  ctx.log(`messages.upsert masuk: ${messages?.length ?? 0} pesan`);
  for (const m of messages ?? []) {
    const inbound = extractInboundWhatsAppMessage(m);
    if (!inbound) {
      // Diagnostik: setiap pesan yang terlewat dicatat alasannya — tidak ada yang hilang diam-diam.
      const rawJid = String(m.key?.remoteJid ?? "");
      const domain = rawJid.includes("@")
        ? rawJid.split("@")[1]
        : "(tanpa domain)";
      const digits = rawJid.split("@")[0].replace(/\D/g, "");
      ctx.log(
        `pesan masuk terlewati dari •••${digits.slice(-4) || "?"} (jid-domain=${domain}, fromMe=${m.key?.fromMe === true ? "ya" : "tidak"}) — jenis: ${inboundMessageKind(m)}`,
      );
      continue;
    }
    // Voice note: unduh audionya di sini (butuh socket) sebelum diteruskan ke STT/service.
    if (inbound.audio) {
      const meta = m.message?.audioMessage ?? {};
      ctx.log(
        `voice note masuk dari •••${inbound.fromPhone.slice(-4)} (${meta.seconds ?? "?"} detik, ${meta.mimetype ?? "audio"}, ptt=${meta.ptt === true ? "ya" : "tidak"})`,
      );
    }
    // Gerbang sebelum unduh (UNIDA-514): voice note terlalu besar atau
    // dari nomor tanpa undangan pendataan aktif tidak diunduh ke memori
    // sama sekali; service tetap menerima penandanya untuk log/balasan
    // sopan tanpa STT.
    const mayDownload =
      inbound.audio &&
      !inbound.audio.oversized &&
      hasActiveRegisterInvite(inbound.fromPhone);
    if (inbound.audio && !mayDownload) {
      ctx.log(
        `voice note dari •••${inbound.fromPhone.slice(-4)} tidak diunduh (${inbound.audio.oversized ? "melebihi batas ukuran/durasi" : "tanpa undangan pendataan aktif"})`,
      );
    }
    if (inbound.audio && inbound.audio.bytes.length === 0 && mayDownload) {
      try {
        const mod = await loadBaileysModule();
        if (typeof mod.downloadMediaMessage === "function") {
          const buf: any = await mod.downloadMediaMessage(
            m,
            "buffer",
            {},
            { logger: undefined },
          );
          if (buf) {
            inbound.audio.bytes = new Uint8Array(buf);
            ctx.log(
              `voice note terunduh: ${inbound.audio.bytes.length} bytes dari •••${inbound.fromPhone.slice(-4)}`,
            );
          } else {
            ctx.log(
              `voice note dari •••${inbound.fromPhone.slice(-4)}: unduhan kosong`,
            );
          }
        }
      } catch (e) {
        ctx.log("gagal mengunduh voice note:", e);
      }
    }
    try {
      await ctx.opts.onInbound?.(inbound);
    } catch (e) {
      ctx.log("gagal meneruskan balasan masuk:", e);
    }
  }
}
