import { computeSKDN, scanMissingServices } from "./scan";
import type { ResolvedScanConfig } from "./bidanSettings";
import type {
  ChildInput,
  ImmunizationInput,
  MeasurementInput,
  ScanFlag,
} from "../../shared/types";

/**
 * Tool registry agen (domain murni, tanpa DB/LLM) — satu-satunya jalur
 * yang boleh dipanggil model bahasa. Setiap tool read-only dan
 * deterministik: angka yang dilihat model adalah output fungsi ini,
 * bukan karangan model. Nama anak tidak pernah keluar dari sini —
 * model hanya menerima `child_alias` (kode register) sebagai referensi.
 */
export interface AgentChild extends ChildInput {
  has_kia_book?: number | boolean;
  child_name?: string | null;
}

export interface KaderAssignmentInput {
  kader_user_id: string;
  kader_label?: string | null;
  rt_rw: string;
  dasawisma?: string | null;
}

export interface AgentToolDataset {
  children: AgentChild[];
  measurements: MeasurementInput[];
  immunizations: ImmunizationInput[];
  kaderAssignments?: KaderAssignmentInput[];
  /** Aturan pindaian bidan (bobot + ambang) — dipakai scan kanonis agar run berikutnya mengikuti pengaturan terbaru. */
  scanConfig?: ResolvedScanConfig;
}

export const AGENT_TOOL_NAMES = [
  "get_register_overview",
  "compute_skdn",
  "scan_missing_services",
  "get_child_history",
  "get_coverage_by_rt",
  "get_kader_workload",
  "draft_household_brief",
] as const;

const fn = (
  name: string,
  description: string,
  properties: Record<string, unknown>,
  required: string[] = [],
) => ({
  type: "function",
  function: {
    name,
    description,
    parameters: {
      type: "object",
      properties,
      additionalProperties: false,
      required,
    },
  },
});
const periodProp = (description: string) =>
  ({
    type: "string",
    description,
    pattern: "^\\d{4}-(0[1-9]|1[0-2])$",
  }) as Record<string, unknown>;

/** Skema tool OpenAI-compatible untuk loop orkestrasi LLM. */
export const AGENT_TOOLS = [
  fn(
    "get_register_overview",
    "Orientasi awal: jumlah balita aktif, catatan timbang/imunisasi, periode tersedia, dan sebaran per RT. Panggil pertama sebelum tool lain.",
    {
      period: periodProp("Periode pindaian yyyy-mm"),
    },
    ["period"],
  ),
  fn(
    "compute_skdn",
    "Hitung SKDN (S/K/D/N) dan rasionya untuk periode dari data register.",
    {
      period: periodProp("Periode yyyy-mm"),
    },
    ["period"],
  ),
  fn(
    "scan_missing_services",
    "Pindai layanan terlewat per balita: belum ditimbang, absen beruntun, berat tidak naik, imunisasi terlewat, penanda BGM dari sumber. Kembalikan daftar terurut prioritas (alias, alasan, skor).",
    {
      period: periodProp("Periode yyyy-mm"),
      min_priority: {
        type: "number",
        description: "Saring skor prioritas minimum 0-100 (default 0 = semua)",
      },
      limit: {
        type: "integer",
        description: "Maksimum anak yang dikembalikan, 1-50 (default 30)",
      },
    },
    ["period"],
  ),
  fn(
    "get_child_history",
    "Telusuri satu balita berdasarkan child_alias dari hasil scan: riwayat timbang, imunisasi terlewat/terjadwal, dan alasan masuk daftar untuk periode ini. Pakai untuk memeriksa anak prioritas tertinggi sebelum menyimpulkan.",
    {
      child_alias: {
        type: "string",
        description:
          "Kode register anak, mis. BAL-004 (persis dari output scan)",
      },
      period: periodProp("Periode yyyy-mm"),
    },
    ["child_alias", "period"],
  ),
  fn(
    "get_coverage_by_rt",
    "Cakupan per RT: jumlah balita, anak terflag, skor tertinggi, imunisasi terlewat, dan kader wilayahnya. Pakai untuk melihat beban per wilayah.",
    {
      period: periodProp("Periode yyyy-mm"),
    },
    ["period"],
  ),
  fn(
    "get_kader_workload",
    "Daftar kader dan wilayah RT penugasannya. Pakai untuk menilai distribusi tugas sebelum antrean disetujui bidan.",
    {},
  ),
  fn(
    "draft_household_brief",
    "Susun brief kunjungan rumah tangga SAJI untuk satu anak: alasan kunjungan, riwayat timbang terakhir, imunisasi tertinggal, checklist konseling. Teks dibuat dari data terstruktur — tanpa kesimpulan diagnosis.",
    {
      child_alias: {
        type: "string",
        description: "Kode register anak (persis dari output scan)",
      },
      period: periodProp("Periode yyyy-mm"),
    },
    ["child_alias", "period"],
  ),
];

export function getRegisterOverview(ds: AgentToolDataset, period: string) {
  const periods = [
    ...new Set(ds.measurements.map((m) => m.period_label)),
  ].sort();
  const rtCounts = new Map<string, number>();
  for (const c of ds.children)
    rtCounts.set(c.rt_rw, (rtCounts.get(c.rt_rw) ?? 0) + 1);
  return {
    period,
    children_total: ds.children.length,
    children_active: ds.children.filter((c) => c.status === "ACTIVE").length,
    has_kia_book_count: ds.children.filter(
      (c) => Number(c.has_kia_book ?? 0) === 1,
    ).length,
    measurements_total: ds.measurements.length,
    immunizations_total: ds.immunizations.length,
    periods_available: periods,
    current_period_has_measurements: periods.includes(period),
    rt_list: [...rtCounts.entries()]
      .map(([rt_rw, children]) => ({ rt_rw, children }))
      .sort((a, b) => a.rt_rw.localeCompare(b.rt_rw)),
  };
}

export function computeSkdnTool(ds: AgentToolDataset, period: string) {
  return computeSKDN({
    children: ds.children.map((c) => ({ has_kia_book: c.has_kia_book ?? 0 })),
    measurements: ds.measurements,
    period,
  });
}

/** Flag kanonis (disimpan server) selalu scan penuh; tampilan ke model boleh disaring. */
export function scanAll(ds: AgentToolDataset, period: string): ScanFlag[] {
  return scanMissingServices({
    children: ds.children,
    measurements: ds.measurements,
    immunizations: ds.immunizations,
    period,
    weights: ds.scanConfig?.weights,
    absentMonthsTrigger: ds.scanConfig?.absentMonthsTrigger,
  });
}

export function scanView(
  flags: ScanFlag[],
  opts: { minPriority?: number; limit?: number },
) {
  const min = Number.isFinite(opts.minPriority)
    ? Math.min(100, Math.max(0, opts.minPriority ?? 0))
    : 0;
  const limit = Number.isFinite(opts.limit)
    ? Math.min(50, Math.max(1, Math.floor(opts.limit ?? 30)))
    : 30;
  return flags.filter((f) => f.priority_score >= min).slice(0, limit);
}

function resolveChild(ds: AgentToolDataset, ref: string): AgentChild {
  const q = ref.trim().toLowerCase();
  const child = ds.children.find(
    (c) =>
      c.id.toLowerCase() === q ||
      c.child_alias.toLowerCase() === q ||
      (c.child_name ?? "").toLowerCase() === q,
  );
  if (!child)
    throw new Error(
      `Balita dengan referensi ${JSON.stringify(ref)} tidak ditemukan di register`,
    );
  return child;
}

function ageMonthsAt(dob: string, period: string): number {
  const b = new Date(dob + "T00:00:00Z");
  const a = new Date(period + "-28T00:00:00Z");
  let months =
    (a.getUTCFullYear() - b.getUTCFullYear()) * 12 +
    (a.getUTCMonth() - b.getUTCMonth());
  if (a.getUTCDate() < b.getUTCDate()) months--;
  return months;
}

export function getChildHistory(
  ds: AgentToolDataset,
  ref: string,
  period: string,
) {
  const child = resolveChild(ds, ref);
  const rows = ds.measurements
    .filter((m) => m.child_id === child.id)
    .sort((a, b) => a.measured_date.localeCompare(b.measured_date));
  const imms = ds.immunizations.filter((i) => i.child_id === child.id);
  const flag = scanAll(ds, period).find((f) => f.child_id === child.id) ?? null;
  const last = rows[rows.length - 1];
  const prev = rows.length > 1 ? rows[rows.length - 2] : null;
  return {
    child_alias: child.child_alias,
    rt_rw: child.rt_rw,
    sex: child.sex,
    date_of_birth: child.date_of_birth,
    age_months: ageMonthsAt(child.date_of_birth, period),
    has_kia_book: Number(child.has_kia_book ?? 0) === 1,
    measurements_total: rows.length,
    measurements: rows.slice(-12).map((m) => ({
      period_label: m.period_label,
      weight_kg: m.weight_kg,
      status_marker_from_source: m.status_marker_from_source,
    })),
    last_weight_change_kg:
      last && prev
        ? Math.round((last.weight_kg - prev.weight_kg) * 100) / 100
        : null,
    immunizations: {
      missed: imms
        .filter((i) => i.dose_status === "MISSED")
        .map((i) => i.antigen),
      due: imms.filter((i) => i.dose_status === "DUE").map((i) => i.antigen),
      given_count: imms.filter((i) => i.dose_status === "GIVEN").length,
    },
    scan: flag
      ? {
          codes: flag.codes,
          reasons: flag.reasons,
          priority_score: flag.priority_score,
          needs_midwife_review: flag.needs_midwife_review,
        }
      : null,
  };
}

export function getCoverageByRt(ds: AgentToolDataset, period: string) {
  const flags = scanAll(ds, period);
  const flagByChild = new Map(flags.map((f) => [f.child_id, f]));
  const missedByChild = new Map<string, number>();
  for (const im of ds.immunizations) {
    if (im.dose_status === "MISSED")
      missedByChild.set(im.child_id, (missedByChild.get(im.child_id) ?? 0) + 1);
  }
  const kaderByRt = new Map(
    (ds.kaderAssignments ?? []).map((a) => [a.rt_rw, a.kader_user_id]),
  );
  const byRt = new Map<
    string,
    {
      rt_rw: string;
      children: number;
      flagged_children: number;
      max_priority_score: number;
      missed_immunizations: number;
      needs_midwife_review: number;
    }
  >();
  for (const c of ds.children) {
    const row = byRt.get(c.rt_rw) ?? {
      rt_rw: c.rt_rw,
      children: 0,
      flagged_children: 0,
      max_priority_score: 0,
      missed_immunizations: 0,
      needs_midwife_review: 0,
    };
    row.children++;
    const f = flagByChild.get(c.id);
    if (f) {
      row.flagged_children++;
      row.max_priority_score = Math.max(
        row.max_priority_score,
        f.priority_score,
      );
      if (f.needs_midwife_review) row.needs_midwife_review++;
    }
    row.missed_immunizations += missedByChild.get(c.id) ?? 0;
    byRt.set(c.rt_rw, row);
  }
  return [...byRt.values()]
    .map((r) => ({ ...r, kader_user_id: kaderByRt.get(r.rt_rw) ?? null }))
    .sort(
      (a, b) =>
        b.flagged_children - a.flagged_children ||
        b.max_priority_score - a.max_priority_score,
    );
}

export function getKaderWorkload(ds: AgentToolDataset) {
  const byKader = new Map<
    string,
    { kader_user_id: string; kader_label: string | null; rt_rw_list: string[] }
  >();
  for (const a of ds.kaderAssignments ?? []) {
    const row = byKader.get(a.kader_user_id) ?? {
      kader_user_id: a.kader_user_id,
      kader_label: a.kader_label ?? null,
      rt_rw_list: [],
    };
    if (!row.rt_rw_list.includes(a.rt_rw)) row.rt_rw_list.push(a.rt_rw);
    byKader.set(a.kader_user_id, row);
  }
  return [...byKader.values()]
    .map((row) => ({
      ...row,
      // Panduan beban mingguan dari pengaturan bidan — antrean tetap
      // disetujui bidan per anak, kapasitas tidak memotong kandidat.
      weekly_visit_capacity_per_kader:
        ds.scanConfig?.weeklyVisitCapacityPerKader ?? null,
    }))
    .sort((a, b) => a.rt_rw_list.join().localeCompare(b.rt_rw_list.join()));
}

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

  const lastRows = history.measurements.slice(-3);
  const lines = [
    `Brief kunjungan rumah — balita ${history.child_alias} (${history.rt_rw}), periode ${period}.`,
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
