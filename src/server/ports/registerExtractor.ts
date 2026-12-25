import type { RegisterDraft } from "@server/modules/messages/domain/parentRegister";

/**
 * Port ekstraksi draf register dari teks ibu.
 * Invariant: hasil ekstraksi selalu melewati klarifikasi "ya/salah" ke ibu
 * sebelum disimpan — tidak ada implementasi ekstraksi yang menulis DB.
 */
export interface RegisterExtractor {
  extract(text: string): Promise<RegisterDraft>;
}
