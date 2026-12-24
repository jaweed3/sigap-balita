import { compressMapResponse } from "./compression";
import { securityHeadersMapResponse } from "./securityHeaders";

/**
 * Satu mapResponse gabungan (UNIDA-496): kompresi dulu, lalu security
 * header ditempel ke hasil AKHIR. Dua mapResponse terpisah terbukti
 * kehilangan header pada respons terkompresi (>=2 KB: HTML/bundle) di
 * production — header yang ditempel ke respons asal tidak ikut terbawa
 * saat kompresi mengganti respons dengan Response baru.
 */
export async function finalizeMapResponse(ctx: {
  response: unknown;
  request: Request;
  set: { status?: unknown; headers?: Record<string, unknown> };
}): Promise<Response | undefined> {
  const compressed = await compressMapResponse(ctx);
  if (compressed instanceof Response) {
    const secured = securityHeadersMapResponse({
      response: compressed,
      set: ctx.set,
    });
    return secured instanceof Response ? secured : compressed;
  }
  return securityHeadersMapResponse(ctx) ?? undefined;
}
