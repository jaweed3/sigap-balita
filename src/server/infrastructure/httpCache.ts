import { createHash } from "node:crypto";

/**
 * Conditional GET untuk endpoint read ber-autentikasi: ETag dari hash
 * (scope pemakai + URL + body JSON). Request berikutnya yang mengirim
 * If-None-Match yang cocok dijawab 304 tanpa body.
 *
 * Sengaja `private, max-age=0, must-revalidate`: data bisa berubah
 * asinkron (balasan WA Baileys masuk tanpa aksi client), jadi tidak ada
 * umur cache positif — browser selalu revalidasi, hematnya di transfer
 * body dan parse JSON, bukan di kesegaran data. `private` melarang
 * cache bersama (mis. CDN di depan tunnel) menyimpan respons ber-cookie.
 *
 * Scope wajib menyertakan identitas pemakai + posyandu dari handler,
 * supaya dua bidan/kader tidak pernah berbagi ETag yang sama.
 */
export function cachedJson(
  request: Request,
  userScope: string,
  body: unknown,
): Response {
  const url = new URL(request.url);
  const text = JSON.stringify(body);
  const etag = `W/"${createHash("sha256")
    .update(`${userScope}|${url.pathname}${url.search}|${text}`)
    .digest("hex")
    .slice(0, 32)}"`;
  const headers: Record<string, string> = {
    etag,
    "cache-control": "private, max-age=0, must-revalidate",
    vary: "Accept-Encoding, Cookie",
    "content-type": "application/json;charset=utf-8",
  };
  const ifNoneMatch = request.headers.get("if-none-match") ?? "";
  const candidates = ifNoneMatch.split(",").map((part) => part.trim());
  if (candidates.includes(etag) || candidates.includes("*")) {
    return new Response(null, { status: 304, headers });
  }
  return new Response(text, { headers });
}

/** Scope ETag stabil per pemakai: baris sesi tidak bocor antar-posyandu/peran. */
export function userScope(user: {
  id: string;
  posyandu_id: string;
  role: string;
}): string {
  return `${user.role}:${user.id}@${user.posyandu_id}`;
}
