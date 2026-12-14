/** DTO akun demo dari server (GET /api/auth/demo-accounts) + label presentasi pemilih peran. */
export interface DemoAccount {
  username: string;
  display_name: string;
  role: "BIDAN" | "KADER";
  rt_rw: string | null;
}

/** Label ringkas pemilih peran: "Bidan", "Kader Sari", "Kader Rina". */
export function demoAccountLabel(a: DemoAccount): string {
  return a.role === "BIDAN" ? "Bidan" : a.display_name;
}

/** Inisial avatar: nama orangnya untuk kader ("Kader Sari" → "S"), bukan huruf K generik. */
export function demoAccountInitial(a: DemoAccount): string {
  const parts = demoAccountLabel(a).trim().split(/\s+/);
  const pick = a.role === "KADER" && parts.length > 1 ? parts[1] : parts[0];
  return (pick?.charAt(0) ?? "?").toUpperCase();
}

/** Keterangan satu kartu peran di Login Demo. */
export function demoAccountDesc(a: DemoAccount): string {
  if (a.role === "BIDAN") return "Penanggung jawab posyandu";
  return a.rt_rw ? `Kader · ${a.rt_rw}` : "Kader posyandu";
}
