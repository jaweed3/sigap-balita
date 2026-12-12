/** Warna meter prioritas tugas dari skor agen. */
export function prioColor(score: number): string {
  return score >= 45
    ? "var(--rose)"
    : score >= 25
      ? "var(--terracotta)"
      : "var(--amber)";
}
