/**
 * Cache identitas sesi untuk boot tanpa jaringan.
 *
 * Yang disimpan hanya `PublicUser` (tanpa token/kata sandi). Cookie sesi tetap
 * HttpOnly dan tidak pernah disalin. Cache dipakai hanya bila perangkat pernah
 * login dan belum logout; 30 hari adalah batas wajar sebelum wajib online lagi.
 */
import type { PublicUser } from "../../../shared/types";

export const SESSION_CACHE_KEY = "sigap_session_user_v1";
export const SESSION_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

export interface SessionStorage {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

export interface CachedSession {
  user: PublicUser;
  saved_at: string;
}

function defaultStorage(): SessionStorage | null {
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null;
  }
}

function isPublicUser(value: unknown): value is PublicUser {
  if (!value || typeof value !== "object") return false;
  const user = value as Record<string, unknown>;
  return (
    typeof user.id === "string" &&
    typeof user.posyandu_id === "string" &&
    typeof user.username === "string" &&
    typeof user.display_name === "string" &&
    (user.role === "BIDAN" || user.role === "KADER")
  );
}

export function saveCachedUser(
  user: PublicUser,
  savedAt: string = new Date().toISOString(),
  storage: SessionStorage | null = defaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(
      SESSION_CACHE_KEY,
      JSON.stringify({ user, saved_at: savedAt }),
    );
  } catch {
    // Kuota penuh/mode privat: boot luring tidak tersedia, login online tetap jalan.
  }
}

export function readCachedUser(
  storage: SessionStorage | null = defaultStorage(),
): CachedSession | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(SESSION_CACHE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const record = parsed as Record<string, unknown>;
    if (!isPublicUser(record.user)) return null;
    if (typeof record.saved_at !== "string") return null;
    // Cache lama (sebelum field demo/email/nama posyandu ada) dinormalkan
    // di sini: cache pra-pemisahan dianggap akun asli (is_demo=false).
    return {
      user: {
        ...record.user,
        email: record.user.email ?? null,
        is_demo: Boolean(record.user.is_demo),
        must_change_password: Boolean(record.user.must_change_password),
        posyandu_name: record.user.posyandu_name || "",
      },
      saved_at: record.saved_at,
    };
  } catch {
    return null;
  }
}

export function isCachedSessionUsable(
  session: CachedSession | null | undefined,
  nowMs: number = Date.now(),
  maxAgeMs: number = SESSION_MAX_AGE_MS,
): boolean {
  if (!session) return false;
  const saved = new Date(session.saved_at).getTime();
  if (Number.isNaN(saved)) return false;
  return nowMs - saved <= maxAgeMs;
}

export function clearCachedUser(
  storage: SessionStorage | null = defaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.removeItem(SESSION_CACHE_KEY);
  } catch {
    // Tidak ada yang bisa dilakukan; cache akan kedaluwarsa sendiri.
  }
}
