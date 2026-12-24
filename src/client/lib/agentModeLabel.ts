/** Label jujur mode aktif agent untuk permukaan UI bidan. Fallback
 *  deterministik ditampilkan terbuka sebagai ketahanan sistem. */

export interface AgentModeInfo {
  label: string;
  description: string;
  tone: "llm" | "deterministic" | "unknown";
}

export function agentModeInfo(mode: string | null | undefined): AgentModeInfo {
  if (mode === "LLM") {
    return {
      label: "Mode AI aktif",
      description:
        "Model bahasa membantu memilih urutan pemeriksaan. Semua angka, urutan akhir, dan keputusan tetap dihitung server serta menunggu persetujuan bidan.",
      tone: "llm",
    };
  }
  if (mode === "DETERMINISTIC_FALLBACK") {
    return {
      label: "Mode aturan tetap aktif",
      description:
        "Ketahanan sistem: bila layanan AI tidak tersedia, alur dan hitungan yang sama tetap berjalan memakai aturan tetap, tanpa mengubah angka maupun keputusan bidan.",
      tone: "deterministic",
    };
  }
  return {
    label: "Mode belum tercatat",
    description:
      "Jalankan pindaian untuk melihat mode yang dipakai. Agen memakai AI bila tersedia dan tetap berjalan dengan aturan tetap bila tidak.",
    tone: "unknown",
  };
}

/** Rapikan teks dari kontrak server untuk tampilan: tanpa long dash. */
export function displayText(text: string | null | undefined): string {
  if (!text) return "";
  return text
    .replace(/\s*[—–]\s*/g, ": ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Asumsi server ditampilkan utuh, hanya nama parameter teknis yang
 *  diganti istilah bahasa bidan tanpa mengubah angka atau makna. */
export function displayAssumption(text: string | null | undefined): string {
  return displayText(text).replaceAll("minutesPerVisit", "menit per kunjungan");
}
