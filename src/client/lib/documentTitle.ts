/**
 * Judul tab dinamis (UNIDA-507): mengikuti layar/peran/halaman, bukan
 * nama posyandu contoh yang tertanam statis di index.html.
 */
export type AuthScreen = "landing" | "login" | "demo";

export function titleForAuthScreen(screen: AuthScreen): string {
  if (screen === "login") return "Masuk · SigapBalita";
  if (screen === "demo") return "Pilih peran demo · SigapBalita";
  return "SigapBalita — Kunjungan Rumah Posyandu";
}

export function titleForAppPage(input: {
  pageTitle?: string | null;
  posyanduName?: string | null;
  isDemo?: boolean;
}): string {
  const parts = [input.pageTitle?.trim(), input.posyanduName?.trim()].filter(
    Boolean,
  );
  if (input.isDemo) parts.push("Demo");
  parts.push("SigapBalita");
  return parts.join(" · ");
}

/** Kunci ingatan pilihan Early Access: modal tidak muncul tiap klik. */
export const EARLY_ACCESS_KEY = "sigap_early_access_seen_v1";

export function earlyAccessSeen(read: (key: string) => string | null): boolean {
  try {
    return read(EARLY_ACCESS_KEY) === "1";
  } catch {
    return false;
  }
}
