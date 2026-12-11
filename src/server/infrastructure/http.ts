import type { Role } from "../../shared/types";
import { currentUser, type HeaderLike } from "./session";
import type { UserRow } from "../repositories/users";

export function errorResponse(status: number, message: string): Response {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { "content-type": "application/json" },
  });
}

/** Mengembalikan UserRow, atau Response error (401/403) yang siap dikembalikan handler. */
export function requireUser(
  headers: HeaderLike,
  role?: Role,
): UserRow | Response {
  const user = currentUser(headers);
  if (!user) return errorResponse(401, "Belum login");
  if (role && user.role !== role)
    return errorResponse(403, "Tidak berwenang untuk peran ini");
  return user;
}
