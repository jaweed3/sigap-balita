import { describe, expect, test } from "bun:test";
import {
  checkRateLimit,
  resetRateLimits,
} from "../src/server/infrastructure/rateLimit";

/** UNIDA-509: jendela rate limit per identitas. */
describe("checkRateLimit (UNIDA-509)", () => {
  test("melewati kuota ditolak dengan retry-after, jendela baru bebas", () => {
    resetRateLimits();
    const t0 = 1_000_000;
    expect(checkRateLimit("k", 2, 60_000, t0).allowed).toBe(true);
    expect(checkRateLimit("k", 2, 60_000, t0 + 1).allowed).toBe(true);
    const blocked = checkRateLimit("k", 2, 60_000, t0 + 2);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSec).toBeGreaterThan(0);
    expect(checkRateLimit("lain", 2, 60_000, t0 + 2).allowed).toBe(true);
    expect(checkRateLimit("k", 2, 60_000, t0 + 60_001).allowed).toBe(true);
  });
});
