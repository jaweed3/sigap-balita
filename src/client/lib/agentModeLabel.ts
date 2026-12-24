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

/** Asumsi server ditampilkan utuh, hanya nama parameter teknis dan
 *  kalimat status snapshot lama yang dirapikan tanpa mengubah angka. */
export function displayAssumption(text: string | null | undefined): string {
  return displayText(text)
    .replaceAll("minutesPerVisit", "menit per kunjungan")
    .replaceAll("scan_config bidan", "pengaturan pindaian bidan")
    .replaceAll("scan_config", "pengaturan pindaian bidan")
    .replaceAll(
      "pada antrean aktif sadar kapasitas yang menunggu persetujuan bidan",
      "pada antrean aktif sadar kapasitas dari hasil pindai terakhir",
    );
}

/** Catatan antrean dari snapshot pindaian dibaca netral terhadap
 *  keputusan bidan yang diambil sesudahnya. */
export function displayQueueNote(text: string | null | undefined): string {
  return displayText(text).replaceAll(
    "muat antrean aktif menunggu persetujuan bidan",
    "muat antrean aktif dari hasil pindai terakhir",
  );
}
