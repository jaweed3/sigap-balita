import { describe, expect, test } from "bun:test";
import { resolveClientIp } from "../src/server/infrastructure/clientIp";

/** UNIDA-511: header proxy tidak dipercaya dari peer publik. */
describe("resolveClientIp (UNIDA-511)", () => {
  const spoofed = {
    "cf-connecting-ip": "1.2.3.4",
    "x-forwarded-for": "5.6.7.8",
  };

  test("peer publik: header spoof diabaikan, peer dipakai", () => {
    expect(resolveClientIp(spoofed, "203.0.113.9", {})).toBe("203.0.113.9");
  });

  test("peer loopback (tunnel): CF-Connecting-IP dipercaya", () => {
    expect(resolveClientIp(spoofed, "127.0.0.1", {})).toBe("1.2.3.4");
    expect(resolveClientIp(spoofed, "::1", {})).toBe("1.2.3.4");
  });

  test("peer privat: X-Forwarded-For pertama dipercaya", () => {
    expect(
      resolveClientIp(
        { "x-forwarded-for": "5.6.7.8, 10.0.0.1" },
        "172.17.0.2",
        {},
      ),
    ).toBe("5.6.7.8");
  });

  test("tanpa peer dan tanpa opt-in: unknown, bukan header", () => {
    expect(resolveClientIp(spoofed, null, {})).toBe("unknown");
    expect(resolveClientIp(spoofed, null, { TRUST_PROXY_HEADERS: "1" })).toBe(
      "1.2.3.4",
    );
  });
});
