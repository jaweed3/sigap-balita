/**
 * Antrian mutasi offline kader — disimpan di localStorage, dieksekusi ulang
 * (flush) saat online/fokus/Sinkronkan. Setiap item punya `key` stabil;
 * untuk outcome, key = client_mutation_id yang sama dengan yang dikirim ke
 * server, jadi pengiriman ulang tidak pernah tercatat dobel di server.
 */
export type QueuedKind = "outcome" | "start" | "phone";

export interface QueuedMutation {
  key: string;
  kind: QueuedKind;
  label: string;
  payload: Record<string, any>;
  queuedAt: string;
  /**
   * Pemilik mutasi. Item lama tanpa `user_id` tetap dianggap milik pemakai
   * perangkat ini; item baru difilter agar antrean kader A tidak terkirim
   * sebagai kader B setelah ganti akun di perangkat yang sama.
   */
  user_id?: string;
}

export interface QueueStorage {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

export const KADER_QUEUE_KEY = "sigap_kader_queue_v1";

function defaultStorage(): QueueStorage | null {
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null;
  }
}

export function loadQueue(
  storage: QueueStorage | null = defaultStorage(),
): QueuedMutation[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(KADER_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter(
          (i) => i && typeof i.key === "string" && typeof i.kind === "string",
        )
      : [];
  } catch {
    return [];
  }
}

export function saveQueue(
  items: QueuedMutation[],
  storage: QueueStorage | null = defaultStorage(),
): void {
  if (!storage) return;
  try {
    if (items.length === 0) storage.removeItem(KADER_QUEUE_KEY);
    else storage.setItem(KADER_QUEUE_KEY, JSON.stringify(items));
  } catch {
    // Penyimpanan penuh/dibatasi browser: antrian sesi ini tetap jalan di memori pemanggil.
  }
}

/** Antrean milik satu kader (item lama tanpa pemilik tetap disertakan). */
export function loadQueueFor(
  userId: string,
  storage: QueueStorage | null = defaultStorage(),
): QueuedMutation[] {
  return loadQueue(storage).filter(
    (item) => !item.user_id || item.user_id === userId,
  );
}

export function countQueueFor(
  userId: string,
  storage: QueueStorage | null = defaultStorage(),
): number {
  return loadQueueFor(userId, storage).length;
}

/** Tambah item; key yang sama tidak diduplikat (outcome yang sama tidak masuk dua kali). */
export function enqueueQueued(
  item: QueuedMutation,
  storage: QueueStorage | null = defaultStorage(),
): QueuedMutation[] {
  const items = loadQueue(storage);
  if (items.some((i) => i.key === item.key)) return items;
  const next = [...items, item];
  saveQueue(next, storage);
  return next;
}

export function removeQueued(
  key: string,
  storage: QueueStorage | null = defaultStorage(),
): QueuedMutation[] {
  const next = loadQueue(storage).filter((i) => i.key !== key);
  saveQueue(next, storage);
  return next;
}

/** Bedakan gagal jaringan (boleh antre) dari penolakan server (400/403/409 — jangan antre). */
export function isNetworkError(e: unknown): boolean {
  if (e instanceof TypeError) return true;
  // NetworkError dari `unwrap` (api.ts) dikenali secara struktural tanpa
  // mengimpor modul treaty ke library murni ini.
  const rec = e as { name?: unknown; code?: unknown } | null;
  if (rec && (rec.name === "NetworkError" || rec.code === "NETWORK_ERROR")) {
    return true;
  }
  const msg = e instanceof Error ? e.message : String(e ?? "");
  return /fetch|network|load failed|offline|timeout/i.test(msg);
}
