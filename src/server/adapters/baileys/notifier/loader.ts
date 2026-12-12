/**
 * Import dinamis: package bersifat opsional — tanpa terpasang,
 * connect/send jatuh ke simulasi, bukan crash saat boot.
 */
export async function loadBaileysModule() {
  const mod: any = await import("@whiskeysockets/baileys" as any);
  const makeWASocket =
    mod.makeWASocket ?? mod.default?.makeWASocket ?? mod.default;
  const useMultiFileAuthState =
    mod.useMultiFileAuthState ?? mod.default?.useMultiFileAuthState;
  const DisconnectReason =
    mod.DisconnectReason ?? mod.default?.DisconnectReason;
  const downloadMediaMessage =
    mod.downloadMediaMessage ?? mod.default?.downloadMediaMessage;
  if (
    typeof makeWASocket !== "function" ||
    typeof useMultiFileAuthState !== "function"
  ) {
    throw new Error(
      "Export Baileys tidak dikenali (makeWASocket/useMultiFileAuthState)",
    );
  }
  return {
    makeWASocket,
    useMultiFileAuthState,
    DisconnectReason,
    downloadMediaMessage,
  };
}
