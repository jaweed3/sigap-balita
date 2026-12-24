/**
 * Snapshot data Hari Ini kader untuk mode luring.
 *
 * Yang disimpan sengaja hanya data milik satu kader: ringkasan, daftar tugas,
 * dan brief per tugas. Cache HTTP tidak dipakai untuk API karena respons
 * ber-cookie dan sensitif; snapshot inilah sumber baca saat jaringan mati.
 * Kunci per user + purge saat logout mencegah data kader lain terbaca.
 */
import type { KaderSummary, KaderTaskList } from "@client/lib/api/summaryTypes";

export const SNAPSHOT_VERSION = 1;
export const SNAPSHOT_PREFIX = "sigap_kader_snapshot_v1";
/** Snapshot lebih tua dari ini tetap dibaca, tetapi UI menandainya data lama. */
export const SNAPSHOT_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export interface SnapshotStorage {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
  key?(i: number): string | null;
  readonly length?: number;
}

export interface BriefSnapshot {
  data: unknown;
  saved_at: string;
}

export interface KaderSnapshot {
  version: number;
  user_id: string;
  posyandu_id: string;
  saved_at: string;
  summary: KaderSummary | null;
  tasks: KaderTaskList;
  briefs: Record<string, BriefSnapshot>;
}

export interface TodaySnapshotInput {
  user_id: string;
  posyandu_id: string;
  summary: KaderSummary | null;
  tasks: KaderTaskList;
  saved_at: string;
}

/** Perubahan optimistis setelah mutasi masuk antrean offline. */
export interface TaskPatch {
  status?: string;
  started_at?: string | null;
  completed_at?: string | null;
  outcome_code?: string | null;
}

function defaultStorage(): SnapshotStorage | null {
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null;
  }
}

export function snapshotKey(userId: string): string {
  return `${SNAPSHOT_PREFIX}:${userId}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function readSnapshot(
  userId: string,
  storage: SnapshotStorage | null = defaultStorage(),
  nowMs: number = Date.now(),
): KaderSnapshot | null {
  if (!storage || !userId) return null;
  try {
    const raw = storage.getItem(snapshotKey(userId));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return null;
    if (parsed.version !== SNAPSHOT_VERSION) return null;
    if (parsed.user_id !== userId) return null;
    if (!Array.isArray(parsed.tasks)) return null;
    if (!isRecord(parsed.briefs)) return null;
    // Purge otomatis (UNIDA-513): snapshot basi >7 hari dihapus dari
    // perangkat, bukan hanya ditandai lama — data kesehatan plaintext
    // tidak boleh menetap tanpa batas di localStorage.
    if (isSnapshotStale(String(parsed.saved_at ?? ""), nowMs)) {
      storage.removeItem(snapshotKey(userId));
      return null;
    }
    return parsed as unknown as KaderSnapshot;
  } catch {
    return null;
  }
}

/** Field sensitif yang tidak boleh ikut snapshot daftar tugas. */
const SENSITIVE_TASK_FIELDS = [
  "mother_phone",
  "health_history",
  "allergies",
  "blood_type",
] as const;

function stripSensitiveTaskFields<T extends Record<string, unknown>>(
  task: T,
): T {
  const copy = { ...task };
  for (const field of SENSITIVE_TASK_FIELDS) delete copy[field];
  return copy;
}

function writeSnapshot(
  snapshot: KaderSnapshot,
  storage: SnapshotStorage | null,
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(snapshotKey(snapshot.user_id), JSON.stringify(snapshot));
    return true;
  } catch {
    // Kuota penuh/mode privat: data luring tidak tersedia, alur online tetap jalan.
    return false;
  }
}

/**
 * Simpan ringkasan + daftar tugas. Brief milik tugas yang masih ada
 * dipertahankan; brief tugas yang sudah hilang dari daftar dipangkas.
 */
export function saveTodaySnapshot(
  input: TodaySnapshotInput,
  storage: SnapshotStorage | null = defaultStorage(),
): KaderSnapshot | null {
  const previous = readSnapshot(input.user_id, storage);
  const taskIds = new Set(input.tasks.map((t) => String(t.id)));
  const briefs: Record<string, BriefSnapshot> = {};
  for (const [taskId, brief] of Object.entries(previous?.briefs ?? {})) {
    if (taskIds.has(taskId)) briefs[taskId] = brief;
  }
  const next: KaderSnapshot = {
    version: SNAPSHOT_VERSION,
    user_id: input.user_id,
    posyandu_id: input.posyandu_id,
    saved_at: input.saved_at,
    summary: input.summary,
    tasks: input.tasks.map((t) =>
      stripSensitiveTaskFields(t as Record<string, unknown>),
    ) as KaderTaskList,
    briefs,
  };
  return writeSnapshot(next, storage) ? next : null;
}

export function saveBriefSnapshot(
  userId: string,
  taskId: string,
  data: unknown,
  savedAt: string,
  storage: SnapshotStorage | null = defaultStorage(),
): boolean {
  const snapshot = readSnapshot(userId, storage);
  if (!snapshot) return false;
  snapshot.briefs[taskId] = { data, saved_at: savedAt };
  return writeSnapshot(snapshot, storage);
}

export function readBriefSnapshot(
  userId: string,
  taskId: string,
  storage: SnapshotStorage | null = defaultStorage(),
): BriefSnapshot | null {
  return readSnapshot(userId, storage)?.briefs[taskId] ?? null;
}

/** Terapkan status optimistis ke tugas di snapshot (setelah antre offline). */
export function patchSnapshotTask(
  userId: string,
  taskId: string,
  patch: TaskPatch,
  savedAt: string,
  storage: SnapshotStorage | null = defaultStorage(),
): KaderSnapshot | null {
  const snapshot = readSnapshot(userId, storage);
  if (!snapshot) return null;
  snapshot.tasks = snapshot.tasks.map((t) =>
    String(t.id) === taskId ? { ...t, ...patch } : t,
  );
  snapshot.saved_at = savedAt;
  return writeSnapshot(snapshot, storage) ? snapshot : null;
}

export function removeSnapshot(
  userId: string,
  storage: SnapshotStorage | null = defaultStorage(),
): void {
  if (!storage || !userId) return;
  try {
    storage.removeItem(snapshotKey(userId));
  } catch {
    // Penyimpanan tidak tersedia — tidak ada yang perlu dihapus.
  }
}

/** Hapus semua snapshot kader di perangkat (logout/ganti akun). */
export function clearAllSnapshots(
  storage: SnapshotStorage | null = defaultStorage(),
): void {
  if (!storage) return;
  try {
    const keys: string[] = [];
    const length = storage.length ?? 0;
    if (typeof storage.key === "function") {
      for (let i = 0; i < length; i++) {
        const key = storage.key(i);
        if (key?.startsWith(`${SNAPSHOT_PREFIX}:`)) keys.push(key);
      }
    }
    for (const key of keys) storage.removeItem(key);
  } catch {
    // Iterasi localStorage bisa gagal di mode privat; purge terbaik sudah dicoba.
  }
}

export function isSnapshotStale(
  savedAt: string | null | undefined,
  nowMs: number = Date.now(),
  maxAgeMs: number = SNAPSHOT_MAX_AGE_MS,
): boolean {
  if (!savedAt) return true;
  const saved = new Date(savedAt).getTime();
  if (Number.isNaN(saved)) return true;
  return nowMs - saved > maxAgeMs;
}
