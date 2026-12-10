import { uuid } from "./db";
import { findUserById, type UserRow } from "../repositories/users";

/** Sesi demo in-memory. Produksi: sesi tersimpan & dapat dicabut per pengguna. */
const sessions = new Map<string, string>();

export function createSession(userId: string): string {
  const token = uuid();
  sessions.set(token, userId);
  return token;
}

/** Elysia memberikan headers sebagai record biasa; helper ini menerima keduanya. */
export type HeaderLike = Headers | Record<string, string | undefined>;

export function destroySession(headers: HeaderLike): void {
  const token = tokenFrom(headers);
  if (token) sessions.delete(token);
}

export function tokenFrom(headers: HeaderLike): string | null {
  const raw = typeof (headers as Headers).get === "function"
    ? ((headers as Headers).get("cookie") ?? "")
    : String((headers as Record<string, string | undefined>)["cookie"] ?? (headers as Record<string, string | undefined>)["Cookie"] ?? "");
  const m = raw.match(/(?:^|;\s*)sid=([^;]+)/);
  return m ? decodeURIComponent(m[1]) : null;
}

export function currentUser(headers: HeaderLike): UserRow | null {
  const token = tokenFrom(headers);
  if (!token) return null;
  const userId = sessions.get(token);
  return userId ? findUserById(userId) : null;
}

export function sessionCookie(token: string): string {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `sid=${token}; HttpOnly; Path=/; SameSite=Lax${secure}`;
}
