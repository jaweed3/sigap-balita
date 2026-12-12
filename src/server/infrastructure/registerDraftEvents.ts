/**
 * Emitter perubahan draf register WA per nomor — jembatan push dari
 * penulisan draf (repository whatsapp) ke stream SSE untuk modal bidan.
 * Modul daun tanpa dependensi agar repository boleh mengimpornya.
 */

type DraftListener = (phone: string) => void;

const listeners = new Set<DraftListener>();

export function subscribeRegisterDraft(listener: DraftListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function emitRegisterDraft(phone: string): void {
  for (const listener of listeners) {
    try {
      listener(phone);
    } catch {
      // listener mati tidak boleh menggagalkan penulisan draf
    }
  }
}
