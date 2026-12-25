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
  ctx: TraceContext,
): TraceStep {
  switch (toolName) {
    case "import_source_exports": {
      const facts: TraceFact[] = [];
      const children = num(output.children);
      const measurements = num(output.measurements);
      const immunizations = num(output.immunizations);
      if (children !== null)
        facts.push({ label: "Balita dimuat", value: children });
      if (measurements !== null)
        facts.push({ label: "Penimbangan", value: measurements });
      if (immunizations !== null)
        facts.push({ label: "Catatan imunisasi", value: immunizations });
      return {
        title: "Data dimuat dari register",
        description:
          "Ekspor register, timbang, dan imunisasi dimuat dari sumber.",
        facts,
      };
    }
    case "scan_missing_services": {
      const visit = num(output.needs_visit);
      const verification = num(output.needs_verification);
      if (visit === null && verification === null) {
        const flags = num(output.flags);
        return {
          title: "Layanan terlewat dipindai",
          description:
            "Absen timbang, BB tidak naik, imunisasi terlewat, penanda BGM, per anak dengan alasan.",
          facts:
            flags !== null
              ? [{ label: "Anak dengan layanan terlewat", value: flags }]
              : [],
        };
      }
      const facts: TraceFact[] = [];
      if (visit !== null)
        facts.push({
          label: "Anak perlu kunjungan atau review bidan",
          value: visit,
        });
      if (verification !== null)
        facts.push({
          label: "Anak perlu verifikasi data",
          value: verification,
        });
      const capacityPerKader = num(output.capacity_per_kader);
      const activeCount = num(output.active_count);
      const waitlistCount = num(output.waitlist_count);
      if (capacityPerKader !== null)
        facts.push({
          label: "Kapasitas per kader",
          value: capacityPerKader,
        });
      if (activeCount !== null)
        facts.push({ label: "Anak muat antrean aktif", value: activeCount });
      if (waitlistCount !== null)
        facts.push({
          label: "Anak masuk daftar tunggu",
          value: waitlistCount,
        });
      return {
        title: "Layanan terlewat dan kualitas data dipindai",
        description:
          "Absen timbang, BB tidak naik, imunisasi terlewat, dan penanda BGM dipisahkan dari kelengkapan data register: anak dengan data kosong, basi, atau bertentangan masuk daftar verifikasi, bukan antrean kunjungan. Kapasitas kader membagi anak yang muat ke antrean aktif dan sisanya ke daftar tunggu terprioritas tanpa tugas aktif.",
        facts,
      };
    }
    case "propose_home_visit_queue": {
      const facts: TraceFact[] = [];
      const accepted = num(output.accepted);
      const rejected = num(output.rejected);
      if (accepted !== null)
        facts.push({ label: "Anak diusulkan", value: accepted });
      if (rejected !== null)
        facts.push({ label: "Usulan ditolak", value: rejected });
      if (typeof output.status === "string")
        facts.push({
          label: "Status antrean",
          value: "Menunggu persetujuan bidan",
        });
      const activeCount = num(output.active_count);
      const waitlistCount = num(output.waitlist_count);
      if (activeCount !== null)
        facts.push({ label: "Anak muat antrean aktif", value: activeCount });
      if (waitlistCount !== null)
        facts.push({
          label: "Anak masuk daftar tunggu",
          value: waitlistCount,
        });
      return {
        title: "Antrean kunjungan diusulkan",
        description:
          "Model mengusulkan antrean dari hasil scan. Server memvalidasi alias, skor, alasan, dan kapasitas kader; antrean aktif menunggu keputusan bidan, daftar tunggu belum mendapat tugas aktif.",
        facts,
      };
    }
    case "draft_reminder_message": {
      const drafts = num(output.drafts);
      const facts: TraceFact[] = [];
      if (drafts !== null)
        facts.push({ label: "Draf disiapkan", value: drafts });
      if (output.status === "DRAFT_REJECTED") {
        facts.push({ label: "Hasil usulan", value: "Ditolak" });
      } else {
        facts.push({
          label: "Status draf",
          value: "Menunggu persetujuan bidan",
        });
      }
      return {
        title: "Draf pengingat disusun",
        description:
          "Teks draf disusun server dari data register tanpa nama, nomor telepon, diagnosis, atau janji layanan. Bidan mengedit atau memutuskan sebelum pesan masuk outbox.",
        facts,
      };
    }
    case "build_home_visit_queue": {
      const verification = num(output.needs_verification);
      const facts: TraceFact[] = [
        { label: "Tugas kunjungan disiapkan", value: ctx.taskCount },
        {
          label: "Kandidat rujukan menunggu bidan",
          value: ctx.referralPending,
        },
      ];
      if (verification !== null)
        facts.push({
          label: "Anak perlu verifikasi data",
          value: verification,
        });
      const capacityPerKader = num(output.capacity_per_kader);
      const activeCount = num(output.active_count);
      const waitlistCount = num(output.waitlist_count);
      if (capacityPerKader !== null)
        facts.push({
          label: "Kapasitas per kader",
          value: capacityPerKader,
        });
      if (activeCount !== null)
        facts.push({ label: "Anak muat antrean aktif", value: activeCount });
      if (waitlistCount !== null)
        facts.push({
          label: "Anak masuk daftar tunggu tanpa tugas",
          value: waitlistCount,
        });
      if (typeof output.assumption === "string" && output.assumption !== "")
        facts.push({ label: "Asumsi kapasitas", value: output.assumption });
      return {
        title: "Antrean kunjungan disusun",
        description:
          "Anak dari jalur perlu kunjungan disusun per RT, terurut prioritas, dengan usulan kader wilayah dan batas kapasitas. Anak pada jalur verifikasi data tidak mendapat tugas kunjungan; overflow masuk daftar tunggu terprioritas tanpa tugas aktif sampai kapasitas dibuka atau bidan menyetujui.",
        facts,
      };
    }
    case "request_midwife_approval":
      return {
        title: "Menunggu keputusan bidan",
        description:
          "Antrean terkunci — tugas jalan hanya setelah bidan menyetujui satu per satu.",
        facts: [
          { label: "Status antrean", value: "Menunggu persetujuan bidan" },
        ],
      };
    case "compute_skn":
    case "compute_skdn": {
      const facts: TraceFact[] = [];
      for (const [label, key] of [
        ["Sasaran (S)", "S"],
        ["Buku KIA (K)", "K"],
        ["Ditimbang (D)", "D"],
        ["Berat naik (N)", "N"],
      ] as const) {
        const v = num(output[key]);
        if (v !== null) facts.push({ label, value: v });
      }
      return {
        title: "Ringkasan SKDN dihitung",
        description: "S / K / D / N bulan ini dari register.",
        facts,
      };
    }
    case "get_register_overview": {
      const facts: TraceFact[] = [];
      const children = num(output.children);
      const measurements = num(output.measurements);
      const immunizations = num(output.immunizations);
      const periods = num(output.periods_available);
      if (children !== null)
        facts.push({ label: "Balita aktif", value: children });
      if (measurements !== null)
        facts.push({ label: "Catatan penimbangan", value: measurements });
      if (immunizations !== null)
        facts.push({ label: "Catatan imunisasi", value: immunizations });
      if (periods !== null)
        facts.push({ label: "Periode tercatat", value: periods });
      return {
        title: "Keadaan register diperiksa",
        description: "Kelengkapan data diperiksa sebelum agen menyimpulkan.",
        facts,
      };
    }
    case "get_child_history": {
      const facts: TraceFact[] = [];
      if (typeof output.rt_rw === "string")
        facts.push({ label: "Wilayah anak", value: output.rt_rw });
      const measurements = num(output.measurements);
      const missed = num(output.missed_immunizations);
      const score = num(output.priority_score);
      if (measurements !== null)
        facts.push({ label: "Riwayat timbang", value: measurements });
      if (missed !== null)
        facts.push({ label: "Imunisasi terlewat", value: missed });
      if (score !== null) facts.push({ label: "Skor prioritas", value: score });
      return {
        title: "Riwayat satu balita ditelusuri",
        description: "Tren timbang + imunisasi satu anak dari hasil scan.",
        facts,
      };
    }
    case "get_coverage_by_rt": {
      const facts: TraceFact[] = [];
      const rtCount = num(output.rt_count);
      const flagged = num(output.flagged_total);
      if (rtCount !== null) facts.push({ label: "Wilayah RT", value: rtCount });
      if (flagged !== null)
        facts.push({ label: "Total anak terflag", value: flagged });
      return {
        title: "Sebaran per RT diperiksa",
        description: "Temuan dikelompokkan per RT dan kader wilayahnya.",
        facts,
      };
    }
    case "get_kader_workload": {
      const facts: TraceFact[] = [];
      const kaders = num(output.kaders);
      const assignments = num(output.assignments);
      if (kaders !== null)
        facts.push({ label: "Kader bertugas", value: kaders });
      if (assignments !== null)
        facts.push({ label: "Penugasan wilayah", value: assignments });
      const capacity = num(output.weekly_visit_capacity_per_kader);
      if (capacity !== null)
        facts.push({ label: "Kapasitas per kader", value: capacity });
      return {
        title: "Beban kader diperiksa",
        description:
          "Kader, wilayah penugasannya, dan kapasitas kunjungan per kader diperiksa.",
        facts,
      };
    }
    case "draft_household_brief": {
      const facts: TraceFact[] = [];
      if (typeof output.rt_rw === "string")
        facts.push({ label: "Wilayah anak", value: output.rt_rw });
      const reasons = num(output.reasons);
      const score = num(output.priority_score);
      if (reasons !== null)
        facts.push({ label: "Alasan kunjungan", value: reasons });
      if (score !== null) facts.push({ label: "Skor prioritas", value: score });
      return {
        title: "Brief kunjungan SAJI disusun",
        description: "Brief dari data terstruktur — tanpa diagnosis.",
        facts,
      };
    }
    case "llm_orchestration": {
      const facts: TraceFact[] = [];
      if (typeof output.model === "string")
        facts.push({ label: "Model", value: output.model });
      const iterations = num(output.iterations);
      if (iterations !== null)
        facts.push({ label: "Putaran penalaran", value: iterations });
      const toolCalls = num(output.tool_calls);
      if (toolCalls !== null)
        facts.push({ label: "Langkah tool tercatat", value: toolCalls });
      return {
        title: "Model bahasa mengorkestrasi",
        description:
          "Model memilih urutan tool, merangkumnya — tetap menunggu persetujuan bidan.",
        facts,
      };
    }
    default:
      return {
        title: toolName,
        description: "",
        facts: Object.entries(output).map(([k, v]) => ({
          label: k,
          value: String(v),
        })),
      };
  }
}

/** Label bahasa polos untuk kode alasan pindaian (dipakai ringkasan "kenapa masuk daftar"). */
export const DATA_QUALITY_ISSUE_LABEL: Record<string, string> = {
  KEY_FIELD_MISSING: "Field kunci register kosong atau tidak valid",
  INVALID_DATE_OF_BIRTH: "Tanggal lahir kosong atau tidak bisa dibaca",
  DUPLICATE_CHILD_ALIAS: "Alias anak ganda di register",
  NO_MEASUREMENT: "Belum ada catatan timbang",
  INVALID_MEASUREMENT_DATE: "Tanggal penimbangan tidak bisa dibaca",
  INVALID_MEASUREMENT_PERIOD: "Periode penimbangan tidak bisa dibaca",
  DATE_PERIOD_MISMATCH: "Tanggal dan periode penimbangan tidak cocok",
  MEASUREMENT_AFTER_PERIOD: "Tanggal penimbangan melebihi periode pindaian",
  MEASUREMENT_BEFORE_BIRTH: "Tanggal penimbangan sebelum lahir",
  INVALID_WEIGHT: "Berat badan tidak masuk akal",
  INVALID_HEIGHT: "Tinggi badan tidak masuk akal",
  IMPLAUSIBLE_WEIGHT_CHANGE: "Selisih berat antar catatan terlalu jauh",
  STALE_LATEST_MEASUREMENT: "Catatan timbang terakhir terlalu basi",
  DUPLICATE_MEASUREMENT_PERIOD: "Catatan timbang ganda pada satu periode",
  CONFLICTING_MEASUREMENT: "Catatan timbang bertentangan",
  IMMUNIZATION_MISSING_DATE: "Imunisasi tanpa tanggal yang bisa dibaca",
  INVALID_IMMUNIZATION_STATUS: "Status imunisasi tidak dikenal",
  EMPTY_IMMUNIZATION_ANTIGEN: "Jenis vaksin kosong",
  DUPLICATE_IMMUNIZATION: "Catatan imunisasi ganda",
  CONFLICTING_IMMUNIZATION: "Status imunisasi bertentangan",
};

export const FLAG_CODE_LABEL: Record<string, string> = {
  ABSENT_CURRENT: "Tidak ditimbang bulan ini",
  ABSENT_STREAK: "Absen beruntun",
  WEIGHT_NOT_UP: "Berat tidak naik / turun",
  IMMUNIZATION_MISSED: "Imunisasi terlewat",
  IMMUNIZATION_DUE: "Imunisasi jatuh tempo",
  HEIGHT_NOT_MEASURED: "Tinggi badan belum diukur",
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
      try {
        flags = JSON.parse(flags);
      } catch {
        flags = [];
      }
    }
    if (!Array.isArray(flags)) continue;
    for (const f of flags) {
      const code = (f as { code?: unknown })?.code;
      if (typeof code !== "string") continue;
      counts.set(code, (counts.get(code) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .map(([code, count]) => ({
      code,
      label: FLAG_CODE_LABEL[code] ?? code,
      count,
    }))
    .sort((a, b) => b.count - a.count);
}
