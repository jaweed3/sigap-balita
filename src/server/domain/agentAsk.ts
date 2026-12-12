/**
 * Klasifikasi pertanyaan bebas bidan untuk "Tanya ke Melati"
 * (POST /api/agent/ask) — murni & deterministik, tanpa LLM.
 *
 * Urutan penting: pertanyaan yang menyebut nama balita dijawab tentang
 * balita itu; sisanya dicocokkan ke intent ringkasan posyandu. Di luar
 * itu → fallback yang jujur (daftar kemampuan), bukan karangan.
 */

export type AskIntent =
  | "help"
  | "skdn"
  | "visit-list"
  | "immunization"
  | "kader-workload"
  | "coverage"
  | "child"
  | "fallback";

export interface AskClassification {
  intent: AskIntent;
  /** Nama balita asli dari daftar, bila intent "child". */
  childName?: string;
}

function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .replace(/\s+/g, " ");
}

/** Balita yang namanya disebut dalam pertanyaan (nama penuh, atau kata
 *  pertama nama yang cukup panjang ≥3 huruf). Terpanjang menang. */
function matchChildName(
  qNorm: string,
  childNames: readonly string[],
): string | undefined {
  let best: string | undefined;
  for (const name of childNames) {
    const n = normalize(name ?? "");
    if (!n) continue;
    const fullHit = qNorm.includes(n);
    const first = n.split(" ")[0] ?? "";
    const firstHit =
      first.length >= 3 && new RegExp(`\\b${first}\\b`).test(qNorm);
    if ((fullHit || firstHit) && (!best || name.length > best.length)) {
      best = name;
    }
  }
  return best;
}

export function detectAskIntent(
  questionRaw: string,
  childNames: readonly string[] = [],
): AskClassification {
  const q = normalize(questionRaw ?? "");
  if (!q) return { intent: "fallback" };

  if (/\b(halo|hei|hai melati|bantuan|bisa apa|kamu bisa apa)\b/.test(q)) {
    return { intent: "help" };
  }
  if (q.includes("skdn")) return { intent: "skdn" };

  const childName = matchChildName(q, childNames);
  // Daftar generik ("anak siapa yang perlu dikunjungi") tidak boleh
  // tertukar dengan pertanyaan tentang satu anak bernama mirip —
  // matchChildName hanya kena bila nama sungguhan disebut.
  if (childName) return { intent: "child", childName };

  if (/(vaksin|imunisasi)/.test(q)) return { intent: "immunization" };
  if (
    /(perlu dikunjungi|perlu perhatian|siapa saja|daftar anak|kun(jungan|jung))/.test(
      q,
    ) &&
    /(siapa|daftar|perlu|anak|balita|kunjungan)/.test(q)
  ) {
    return { intent: "visit-list" };
  }
  if (/(tugas saya|tugasku)/.test(q)) return { intent: "visit-list" };
  if (q.includes("kader")) return { intent: "kader-workload" };
  if (/(coverage|cakupan|per rt|wilayah|per wilayah)/.test(q)) {
    return { intent: "coverage" };
  }
  return { intent: "fallback" };
}

/** Contoh pertanyaan yang bisa dijawab Melati — dipakai fallback & help. */
export const ASK_EXAMPLES: readonly string[] = [
  "Siapa anak yang perlu dikunjungi bulan ini?",
  "SKDN bulan ini berapa?",
  "Imunisasi apa saja yang tertinggal?",
  "Beban tugas tiap kader bagaimana?",
  "Cakupan kunjungan per RT bagaimana?",
  "Berat Citra terakhir berapa?",
];
