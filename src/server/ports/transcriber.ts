/**
 * Port speech-to-text untuk voice note WA ibu.
 * Invariant: hasil kosong/gagal SELALU null — pemanggil menampilkan
 * fallback yang jujur (minta diketik), tidak pernah mengarang transkrip.
 */
export interface Transcriber {
  transcribe(audio: Uint8Array, mimeType?: string): Promise<string | null>;
}
