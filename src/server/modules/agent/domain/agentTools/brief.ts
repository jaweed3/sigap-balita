import type { AgentToolDataset } from "@server/modules/agent/domain/agentTools/definitions";
import { getChildHistory } from "@server/modules/agent/domain/agentTools/childHistory";

export const SAJI_CHECKLIST = [
  "S — Salam dan perkenalkan diri sebagai kader posyandu setempat",
  "A — Ajak bicara: tanyakan kabar anak dan alasan ibu tidak hadir di hari buka",
  "J — Jelaskan dan bantu: sampaikan alasan kunjungan dari data, bantu jadwalkan ke posyandu/pustu",
  "I — Ingatkan: Buku KIA dibawa, jadwal imunisasi kejar, dan kapan posyandu berikutnya",
] as const;

export function draftHouseholdBrief(
  ds: AgentToolDataset,
  ref: string,
  period: string,
) {
  const history = getChildHistory(ds, ref, period);
  const counseling: string[] = [];
  if (!history.has_kia_book)
    counseling.push(
      "Ibu belum tercatat memiliki Buku KIA — tanyakan dan arahkan penerbitannya di hari buka.",
    );
  if (history.immunizations.missed.length > 0)
    counseling.push(
      `Jadwalkan imunisasi kejar di posyandu/pustu: ${history.immunizations.missed.join(", ")}.`,
    );
  if (history.age_months < 24)
    counseling.push(
      "Ingatkan MPASI sesuai usia dan variasi protein hewani sesuai Buku KIA.",
    );
  if (history.scan?.codes.includes("WEIGHT_NOT_UP"))
    counseling.push(
      "Berat tidak naik pada dua penimbangan terakhir — arahkan ibu membawa anak di penimbangan berikutnya untuk verifikasi bidan (bukan diagnosis di rumah).",
    );
  counseling.push(
    "Sampaikan tanda bahaya (anak lemas, tidak mau menyusu, kejang, sesak) harus segera ke fasilitas kesehatan / bidan hari itu juga.",
  );

  if (history.data_verification) {
    return {
      child_alias: history.child_alias,
      rt_rw: history.rt_rw,
      reasons: [...history.data_verification.reasons],
      priority_score: 0,
      saji_checklist: [...SAJI_CHECKLIST],
      counseling_points: [] as string[],
      brief: [
        `Catatan verifikasi data register, balita ${history.child_alias} (${history.rt_rw}), periode ${period}.`,
        `Data yang perlu diperbaiki atau dikonfirmasi bidan: ${history.data_verification.reasons.join("; ")}.`,
        "Belum ada brief kunjungan rumah karena data register perlu diverifikasi lebih dulu. Ini bukan kesimpulan gizi atau diagnosis.",
      ].join("\n"),
    };
  }

  const lastRows = history.measurements.slice(-3);
  const lines = [
    `Brief kunjungan rumah untuk balita ${history.child_alias} (${history.rt_rw}), periode ${period}.`,
    `Alasan kunjungan: ${history.scan ? history.scan.reasons.join("; ") : "tidak ada tanda layanan terlewat pada periode ini"}.`,
    lastRows.length
      ? `Riwayat timbang terakhir: ${lastRows.map((m) => `${m.period_label} ${m.weight_kg} kg`).join(" → ")}${history.last_weight_change_kg !== null ? ` (perubahan terakhir ${history.last_weight_change_kg} kg)` : ""}.`
      : "Belum ada riwayat penimbangan tercatat.",
    history.immunizations.missed.length
      ? `Imunisasi terlewat menurut catatan sumber: ${history.immunizations.missed.join(", ")}.`
      : "Tidak ada imunisasi terlewat tercatat.",
    "Checklist SAJI:",
    ...SAJI_CHECKLIST.map((s) => `- ${s}`),
    "Poin konseling:",
    ...counseling.map((s) => `- ${s}`),
    "Catatan: brief ini konteks kunjungan, bukan kesimpulan gizi/diagnosis — verifikasi tetap di hari buka oleh bidan.",
  ];
  return {
    child_alias: history.child_alias,
    rt_rw: history.rt_rw,
    reasons: history.scan?.reasons ?? [],
    priority_score: history.scan?.priority_score ?? 0,
    saji_checklist: [...SAJI_CHECKLIST],
    counseling_points: counseling,
    brief: lines.join("\n"),
  };
}
