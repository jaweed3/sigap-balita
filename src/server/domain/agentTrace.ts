/**
 * Penjelasan langkah agen untuk UI Jejak Agen (domain backend — murni).
 *
 * Tool call internal (`scan_missing_services` dst.) tidak berarti apa-apa
 * bagi bidan. Fungsi ini menerjemahkannya menjadi judul + deskripsi
 * bahasa polos + fakta angka dari output tool yang sebenarnya,
 * supaya halaman audit bisa dipahami tanpa membaca kode.
 */

export interface TraceFact {
  label: string;
  value: string | number;
}

export interface TraceStep {
  title: string;
  description: string;
  facts: TraceFact[];
}

export interface TraceContext {
  taskCount: number;
  referralPending: number;
}

function num(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

export function describeToolCall(
  toolName: string,
  output: Record<string, unknown>,
  ctx: TraceContext
): TraceStep {
  switch (toolName) {
    case "import_source_exports": {
      const facts: TraceFact[] = [];
      const children = num(output.children);
      const measurements = num(output.measurements);
      const immunizations = num(output.immunizations);
      if (children !== null) facts.push({ label: "Balita dimuat", value: children });
      if (measurements !== null) facts.push({ label: "Penimbangan", value: measurements });
      if (immunizations !== null) facts.push({ label: "Catatan imunisasi", value: immunizations });
      return {
        title: "Data dimuat dari register",
        description:
          "Register balita, catatan penimbangan, dan catatan imunisasi bulan ini dimuat ke sistem. Baris yang tidak valid dicatat sebagai error impor, bukan hilang diam-diam.",
        facts,
      };
    }
    case "scan_missing_services": {
      const flags = num(output.flags);
      return {
        title: "Layanan terlewat dipindai",
        description:
          "Setiap balita diperiksa dengan aturan tetap: belum ditimbang bulan ini, absen beruntun, berat tidak naik, imunisasi terlewat, dan penanda BGM dari sumber. Hasilnya berupa alasan yang bisa dibaca, bukan skor misterius.",
        facts: flags !== null ? [{ label: "Anak dengan layanan terlewat", value: flags }] : [],
      };
    }
    case "build_home_visit_queue":
      return {
        title: "Antrean kunjungan disusun",
        description:
          "Anak terpilih disusun jadi daftar kunjungan rumah yang sudah dikelompokkan per RT dan diurutkan prioritasnya, lengkap dengan usulan kader penanggung jawab tiap wilayah.",
        facts: [
          { label: "Tugas kunjungan disiapkan", value: ctx.taskCount },
          { label: "Kandidat rujukan menunggu bidan", value: ctx.referralPending },
        ],
      };
    case "request_midwife_approval":
      return {
        title: "Menunggu keputusan bidan",
        description:
          "Antrean dikunci untuk diperiksa bidan. Agen tidak mengirim apa pun: tugas ke kader, pesan ke orang tua, dan rujukan hanya berjalan setelah bidan menyetujui satu per satu.",
        facts: [{ label: "Status antrean", value: "Menunggu persetujuan bidan" }],
      };
    default:
      return {
        title: toolName,
        description: "",
        facts: Object.entries(output).map(([k, v]) => ({ label: k, value: String(v) })),
      };
  }
}

/** Label bahasa polos untuk kode alasan pindaian (dipakai ringkasan "kenapa masuk daftar"). */
export const FLAG_CODE_LABEL: Record<string, string> = {
  ABSENT_CURRENT: "Tidak ditimbang bulan ini",
  ABSENT_STREAK: "Absen beruntun",
  WEIGHT_NOT_UP: "Berat tidak naik / turun",
  IMMUNIZATION_MISSED: "Imunisasi terlewat",
  SOURCE_MARKER_BGM: "Penanda BGM dari sumber",
  AGE_UNDER_12MO: "Usia di bawah 12 bulan",
};

export interface FlagCount {
  code: string;
  label: string;
  count: number;
}

/** Hitung sebaran alasan dari reason_flags semua tugas kunjungan siklus ini. */
export function flagBreakdown(tasks: { reason_flags: unknown }[]): FlagCount[] {
  const counts = new Map<string, number>();
  for (const t of tasks) {
    let flags: unknown = t.reason_flags;
    if (typeof flags === "string") {
      try { flags = JSON.parse(flags); } catch { flags = []; }
    }
    if (!Array.isArray(flags)) continue;
    for (const f of flags) {
      const code = (f as { code?: unknown })?.code;
      if (typeof code !== "string") continue;
      counts.set(code, (counts.get(code) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .map(([code, count]) => ({ code, label: FLAG_CODE_LABEL[code] ?? code, count }))
    .sort((a, b) => b.count - a.count);
}
