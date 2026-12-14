/**
 * Service worker app shell SigapBalita.
 *
 * Tanggung jawab sengaja sempit: aset statis + navigasi SPA. API tidak
 * pernah di-cache di sini karena responsnya ber-cookie dan sensitif; data
 * luring kader disimpan eksplisit di snapshot per pengguna oleh aplikasi.
 * Naikkan CACHE_VERSION saat strategi cache berubah.
 */
const CACHE_VERSION = "sigap-static-v1";
const CACHE_PREFIX = "sigap-static-";
const CORE = [
  "/",
  "/index.html",
  "/manifest.webmanifest",
  "/mascot-loading.webp",
  "/icon-192.png",
  "/icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_VERSION);
      await Promise.allSettled(CORE.map((url) => cache.add(url)));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter(
            (key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_VERSION,
          )
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  const data = event.data;
  if (data && data.type === "PRECACHE" && Array.isArray(data.urls)) {
    event.waitUntil(precache(data.urls));
  }
});

async function precache(urls) {
  const cache = await caches.open(CACHE_VERSION);
  const unique = [
    ...new Set(
      urls.filter(
        (url) =>
          typeof url === "string" &&
          url.startsWith("/") &&
          !url.startsWith("/api/") &&
          url !== "/sw.js",
      ),
    ),
  ];
  await Promise.allSettled(
    unique.map(async (url) => {
      const hit = await cache.match(url);
      if (!hit) await cache.add(url);
    }),
  );
}

function isStaticAsset(pathname) {
  return (
    pathname.startsWith("/assets/") ||
    /\.(?:css|js|mjs|webmanifest|webp|png|jpg|jpeg|svg|ico|woff2?|csv|mp3|m4a|ogg|wav)$/i.test(
      pathname,
    )
  );
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname === "/health") return;
  if (url.pathname === "/sw.js") return;
  if (request.headers.has("range")) return; // audio/video parsial tidak di-cache

  if (request.mode === "navigate") {
    event.respondWith(networkFirstDocument(request));
    return;
  }
  if (isStaticAsset(url.pathname)) {
    event.respondWith(cacheFirst(request));
  }
});

async function networkFirstDocument(request) {
  const cache = await caches.open(CACHE_VERSION);
  try {
    const response = await withTimeout(fetch(request), 4000);
    if (response.ok) {
      cache.put("/index.html", response.clone());
    }
    return response;
  } catch {
    const cached =
      (await cache.match("/index.html")) || (await cache.match("/"));
    return cached || offlineDocument();
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE_VERSION);
  const hit = await cache.match(request);
  if (hit) return hit;
  try {
    const response = await fetch(request);
    if (response.ok) cache.put(request, response.clone());
    return response;
  } catch {
    return (
      hit ||
      new Response("", { status: 504, statusText: "Tidak tersedia luring" })
    );
  }
}

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

function offlineDocument() {
  return new Response(
    `<!doctype html><html lang="id"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>SigapBalita — butuh koneksi sekali</title>
<style>body{font-family:'Plus Jakarta Sans',system-ui,sans-serif;background:#fbf7f0;color:#1f2421;display:grid;place-items:center;min-height:100vh;margin:0;padding:24px;text-align:center}h1{font-family:Georgia,serif;color:#134435;font-size:26px;margin:0 0 8px}p{margin:0;color:#5d635d;max-width:34ch}</style>
</head><body><div><h1>SigapBalita</h1><p>Aplikasi belum tersimpan di perangkat ini. Sambungkan internet sekali, buka halaman, lalu coba lagi tanpa sinyal.</p></div></body></html>`,
    { headers: { "content-type": "text/html;charset=utf-8" } },
  );
}
