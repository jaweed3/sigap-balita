/**
 * IP client untuk throttle/audit (UNIDA-511): header proxy
 * (CF-Connecting-IP/X-Forwarded-For) hanya dipercaya bila peer TCP
 * adalah loopback/jaringan privat (tunnel lokal seperti cloudflared)
 * atau operator menyetel TRUST_PROXY_HEADERS=1. Peer publik yang
 * mengakses origin langsung tidak bisa memalsukan IP lewat header —
 * alamat peer-nya sendiri yang dipakai.
 */
function isPrivatePeer(address: string): boolean {
  const ip = address
    .trim()
    .toLowerCase()
    .replace(/^::ffff:/, "");
  if (ip === "::1" || ip.startsWith("fe80:") || /^f[cd]/.test(ip)) {
    return true;
  }
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return false;
  const [a, b] = parts;
  return (
    a === 127 ||
    a === 10 ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168)
  );
}

export function resolveClientIp(
  headers: Record<string, string | undefined>,
  peerAddress?: string | null,
  env: Record<string, string | undefined> = process.env,
): string {
  const peer = peerAddress?.trim() || null;
  const trustHeaders =
    env.TRUST_PROXY_HEADERS === "1" || (peer !== null && isPrivatePeer(peer));
  if (trustHeaders) {
    const cf = headers["cf-connecting-ip"]?.trim();
    if (cf) return cf.slice(0, 64);
    const forwarded = headers["x-forwarded-for"]?.split(",")[0]?.trim();
    if (forwarded) return forwarded.slice(0, 64);
  }
  return peer ?? "unknown";
}

/** Ambil alamat peer dari konteks Elysia/Bun bila server sedang listen. */
export function peerAddressOf(ctx: {
  server?: unknown;
  request?: Request;
}): string | null {
  try {
    const server = ctx.server as
      { requestIP?: (req: Request) => { address?: string } | null } | undefined;
    if (!server?.requestIP || !ctx.request) return null;
    return server.requestIP(ctx.request)?.address ?? null;
  } catch {
    return null;
  }
}
