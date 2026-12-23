import { createHash } from "node:crypto";
import { db } from "../../../src/server/infrastructure/db";
import {
  createSession,
  SESSION_MAX_PER_USER,
} from "../../../src/server/infrastructure/session";
import { assert, insertSessionRow, meStatus } from "../scenarioHttp";
import type { SecurityPhaseCtx } from "./phaseCookies";

/** Fase 1: idle timeout 48 jam (sliding touch) + cap sesi per pengguna. */
export async function checkSessionIdleAndCap(ctx: SecurityPhaseCtx) {
  const { app, bidanId, realPosyanduId } = ctx;
  // --- Fase 1: idle timeout 48 jam (sliding touch) + cap sesi per pengguna.
  const hourMs = 3_600_000;
  const nowMs = Date.now();
  const iso = (ms: number) => new Date(ms).toISOString();

  const idleToken = "token-idle-uji";
  insertSessionRow(
    idleToken,
    bidanId,
    iso(nowMs - 49 * hourMs),
    iso(nowMs - 49 * hourMs),
    iso(nowMs + 24 * hourMs),
  );
  assert(
    (await meStatus(app, `__Host-sid=${idleToken}`)) === 401,
    "sesi idle 49 jam ditolak walau belum absolute-expired",
  );
  assert(
    !db
      .query(`SELECT token_hash FROM sessions WHERE token_hash = ?`)
      .get(createHash("sha256").update(idleToken).digest("hex")),
    "baris sesi idle terhapus",
  );

  const nearToken = "token-near-idle-uji";
  const nearLastSeenIso = iso(nowMs - 47 * hourMs);
  insertSessionRow(
    nearToken,
    bidanId,
    iso(nowMs - 47 * hourMs),
    nearLastSeenIso,
    iso(nowMs + 24 * hourMs),
  );
  assert(
    (await meStatus(app, `__Host-sid=${nearToken}`)) === 200,
    "sesi idle 47 jam masih diterima",
  );
  const nearRow = db
    .query(`SELECT last_seen_at FROM sessions WHERE token_hash = ?`)
    .get(createHash("sha256").update(nearToken).digest("hex")) as {
    last_seen_at: string;
  } | null;
  assert(nearRow !== null, "baris sesi 47 jam masih ada");
  assert(
    (nearRow?.last_seen_at ?? "") > nearLastSeenIso,
    "last_seen_at tergeser (sliding touch)",
  );

  const kader2Id = (
    db
      .query(
        `SELECT id FROM users WHERE username = 'kader2' AND posyandu_id = ?`,
      )
      .get(realPosyanduId) as { id: string }
  ).id;
  const tokens: string[] = [];
  for (let i = 0; i < SESSION_MAX_PER_USER + 2; i++) {
    tokens.push(createSession(kader2Id));
  }
  const kader2Count = db
    .query(`SELECT COUNT(*) AS n FROM sessions WHERE user_id = ?`)
    .get(kader2Id) as { n: number };
  assert(
    kader2Count.n === SESSION_MAX_PER_USER,
    `sesi kader2 dibatasi ${SESSION_MAX_PER_USER}`,
  );
  assert(
    (await meStatus(app, `__Host-sid=${tokens[0]}`)) === 401,
    "sesi tertua tergusur oleh cap",
  );
  assert(
    (await meStatus(app, `__Host-sid=${tokens[tokens.length - 1]}`)) === 200,
    "sesi terbaru hidup",
  );
}
