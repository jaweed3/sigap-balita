/**
 * Preferensi lipat sidebar per peran. Default TERBUKA (label + badge +
 * MODE DEMO terlihat); hanya pilihan eksplisit pengguna yang melipatnya,
 * dan pilihan itu diingat antar sesi di browser yang sama.
 */
export function sidebarPreferenceKey(role: string): string {
  return `sigap_sidebar_collapsed_${role.toLowerCase()}`;
}

/** Hanya "1" yang berarti terlipat; nilai lain/korup = terbuka. */
export function parseSidebarCollapsed(raw: string | null): boolean {
  return raw === "1";
}

export function serializeSidebarCollapsed(collapsed: boolean): string {
  return collapsed ? "1" : "0";
}

export function loadSidebarCollapsed(role: string): boolean {
  try {
    return parseSidebarCollapsed(
      localStorage.getItem(sidebarPreferenceKey(role)),
    );
  } catch {
    return false;
  }
}

export function saveSidebarCollapsed(role: string, collapsed: boolean): void {
  try {
    localStorage.setItem(
      sidebarPreferenceKey(role),
      serializeSidebarCollapsed(collapsed),
    );
  } catch {
    // localStorage penuh/diblokir: preferensi sesi ini tetap jalan.
  }
}
