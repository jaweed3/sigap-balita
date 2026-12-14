/**
 * Registrasi kerang luring (service worker) untuk build produksi.
 *
 * Service worker hanya mengurus aset statis/app shell. Data API tetap
 * ditangani snapshot per-kader (lihat snapshot.ts) supaya tidak ada cache
 * HTTP ber-cookie yang bocor antar pengguna. Di mode dev tidak didaftarkan:
 * HMR Vite dan SW tidak boleh berebut cache.
 */
export function registerOfflineShell(): void {
  if (!import.meta.env.PROD) return;
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator))
    return;

  const start = () => {
    navigator.serviceWorker
      .register("/sw.js", { updateViaCache: "none" })
      .then(async (registration) => {
        await navigator.serviceWorker.ready;
        sendPrecache(registration.active);
        navigator.serviceWorker.addEventListener("controllerchange", () => {
          sendPrecache(navigator.serviceWorker.controller);
        });
      })
      .catch(() => {
        // App tetap berjalan online; mode luring hanya tidak tersedia.
      });
  };

  if (document.readyState === "complete") start();
  else window.addEventListener("load", start, { once: true });
}

function sendPrecache(target: ServiceWorker | null): void {
  if (!target) return;
  target.postMessage({
    type: "PRECACHE",
    urls: collectStaticUrls(),
  });
}

/** URL aset yang sudah dimuat halaman ini — dipakai SW untuk precache awal. */
export function collectStaticUrls(): string[] {
  const urls = new Set<string>([
    "/",
    "/index.html",
    "/manifest.webmanifest",
    "/mascot-loading.webp",
  ]);
  for (const entry of performance.getEntriesByType("resource")) {
    let parsed: URL;
    try {
      parsed = new URL(entry.name, window.location.href);
    } catch {
      continue;
    }
    if (parsed.origin !== window.location.origin) continue;
    if (parsed.pathname.startsWith("/api/")) continue;
    if (parsed.pathname === "/health" || parsed.pathname === "/sw.js") continue;
    urls.add(parsed.pathname + parsed.search);
  }
  return [...urls];
}
