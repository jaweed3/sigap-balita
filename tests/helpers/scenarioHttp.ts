import { createHash } from "node:crypto";
import type { createApp } from "../../src/server/app";
import { db } from "../../src/server/infrastructure/db";

/** Helper HTTP bersama skenario subprocess (assert/cookie/token sesi). */
export function assert(cond: boolean, label: string): void {
  if (!cond) throw new Error(`ASSERT GAGAL: ${label}`);
}

export async function postJson(
  app: ReturnType<typeof createApp>,
  path: string,
  body: Record<string, string>,
  cookie?: string,
): Promise<Response> {
  return app.handle(
    new Request(`http://localhost${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(cookie ? { cookie } : {}),
      },
      body: JSON.stringify(body),
    }),
  );
}

export function cookieOf(res: Response): string {
  return (res.headers.get("set-cookie") ?? "").split(";")[0];
}

export function tokenOf(cookie: string): string {
  return cookie.slice(cookie.indexOf("=") + 1);
}

export function insertSessionRow(
  token: string,
  userId: string,
  createdIso: string,
  lastSeenIso: string,
  expiresIso: string,
): void {
  db.query(
    `INSERT INTO sessions (token_hash, user_id, created_at, last_seen_at, expires_at) VALUES (?, ?, ?, ?, ?)`,
  ).run(
    createHash("sha256").update(token).digest("hex"),
    userId,
    createdIso,
    lastSeenIso,
    expiresIso,
  );
}

export async function meStatus(
  app: ReturnType<typeof createApp>,
  cookie: string,
): Promise<number> {
  const res = await app.handle(
    new Request("http://localhost/api/auth/me", { headers: { cookie } }),
  );
  const status = res.status;
  await res.arrayBuffer();
  return status;
}
