import type {
  ChildInput,
  ImmunizationInput,
  MeasurementInput,
  ScanFlag,
} from "../../shared/types";

export type Flag = ScanFlag;

function ageMonths(bornIso: string, atIso: string): number {
  const b = new Date(bornIso + "T00:00:00Z");
  const a = new Date(atIso + "T00:00:00Z");
  let months =
    (a.getUTCFullYear() - b.getUTCFullYear()) * 12 +
    (a.getUTCMonth() - b.getUTCMonth());
  if (a.getUTCDate() < b.getUTCDate()) months--;
  return months;
}

/**
 * Scanner deterministik layanan terlewat. Periode adalah bulan berjalan
 * (mis. "2026-11"). Status gizi tidak dihitung ulang — penanda BGM dari
 * sumber hanya menjadi kandidat review bidan.
 */
export function scanMissingServices(input: {
  children: ChildInput[];
  measurements: MeasurementInput[];
  immunizations: ImmunizationInput[];
  period: string;
  weights?: {
    absentCurrent: number;
    absentStreak: number;
    weightNotUp: number;
    immunizationMissed: number;
    immunizationDue: number;
    heightNotMeasured: number;
    ageUnder12: number;
  };
  /**
   * Bulan absen beruntun minimal pemicu flag absen (pengaturan bidan,
   * default 1). Bonus absen beruntun diberikan mulai trigger+1 bulan.
   */
  absentMonthsTrigger?: number;
}): Flag[] {
  const triggerRaw = input.absentMonthsTrigger;
  const absentTrigger =
    typeof triggerRaw === "number" &&
    Number.isFinite(triggerRaw) &&
    Math.floor(triggerRaw) >= 1
      ? Math.floor(triggerRaw)
      : 1;
  const w = input.weights ?? {
    absentCurrent: 20,
    absentStreak: 30,
    weightNotUp: 25,
    immunizationMissed: 25,
    immunizationDue: 15,
    heightNotMeasured: 10,
    ageUnder12: 10,
  };
  const periods = [
    ...new Set(input.measurements.map((m) => m.period_label)),
  ].sort();
  const currentIdx = periods.indexOf(input.period);
  const byChild = new Map<string, MeasurementInput[]>();
  for (const m of input.measurements) {
    const arr = byChild.get(m.child_id) ?? [];
    arr.push(m);
    byChild.set(m.child_id, arr);
  }
  for (const arr of byChild.values())
    arr.sort((a, b) => a.measured_date.localeCompare(b.measured_date));

  const periodEndApprox = `${input.period}-28`;
  const missedImm = new Map<string, string[]>();
  const dueImm = new Map<string, string[]>();
  for (const im of input.immunizations) {
    if (im.dose_status === "GIVEN") continue;
    if (im.dose_status === "MISSED") {
      // MISSED tetap satu-satunya flag untuk dosis terlewat — jangan dihitung
      // ganda sebagai jatuh tempo.
      const arr = missedImm.get(im.child_id) ?? [];
      arr.push(im.antigen);
      missedImm.set(im.child_id, arr);
      continue;
    }
    // due_date ISO: bulan jatuh tempo tidak melewati periode berjalan berarti
    // jatuh tempo paling lambat akhir periode.
    const dueByDate =
      im.due_date !== null && im.due_date.slice(0, 7) <= input.period;
    if (!dueByDate && im.dose_status !== "DUE") continue;
    const arr = dueImm.get(im.child_id) ?? [];
    if (!arr.includes(im.antigen)) arr.push(im.antigen);
    dueImm.set(im.child_id, arr);
  }
  const flags: Flag[] = [];

  for (const child of input.children) {
    if (child.status !== "ACTIVE") continue;
    const born = new Date(child.date_of_birth + "T00:00:00Z");
    const periodStart = new Date(input.period + "-01T00:00:00Z");
    if (born > periodStart) continue;

    const rows = byChild.get(child.id) ?? [];
    const presentPeriods = new Set(rows.map((r) => r.period_label));
    const codes: string[] = [];
    const reasons: string[] = [];
    let score = 0;
    let review = false;

    const absentNow = !presentPeriods.has(input.period);
    let streak = 0;
    const bornPeriod = child.date_of_birth.slice(0, 7);
    if (currentIdx >= 0) {
      for (let i = currentIdx; i >= 0; i--) {
        if (periods[i] < bornPeriod) break; // bulan sebelum anak lahir tidak dihitung absen
        if (!presentPeriods.has(periods[i])) streak++;
        else break;
      }
    }
    // Flag absen mengikuti ambang bidan; bila periode berjalan tidak ada
    // di daftar periode pengukuran sama sekali (currentIdx < 0), perilaku
    // lama dipertahankan: semua anak absen pada periode itu terflag.
    if (absentNow && (currentIdx < 0 || streak >= absentTrigger)) {
      score += w.absentCurrent;
      codes.push("ABSENT_CURRENT");
      reasons.push(`Tidak tercatat ditimbang pada ${input.period}`);
      if (streak >= absentTrigger + 1) {
        score += w.absentStreak;
        codes.push("ABSENT_STREAK");
        reasons.push(
          `Absen ${streak} bulan beruntun (terakhir ${rows.filter((r) => r.period_label < input.period).at(-1)?.period_label ?? "belum pernah"})`,
        );
      }
    }

    if (rows.length >= 2) {
      const last = rows[rows.length - 1];
      const prev = rows[rows.length - 2];
      if (last.weight_kg <= prev.weight_kg) {
        score += w.weightNotUp;
        codes.push("WEIGHT_NOT_UP");
        reasons.push(
          `Berat tidak naik/turun: ${prev.period_label} ${prev.weight_kg} kg → ${last.period_label} ${last.weight_kg} kg`,
        );
      }
      if (last.status_marker_from_source === "BGM") {
        codes.push("SOURCE_MARKER_BGM");
        reasons.push(
          "Penanda BGM dari sumber pada penimbangan terakhir — perlu review bidan (bukan label sistem)",
        );
        review = true;
      }
    } else if (
      rows.length === 1 &&
      rows[0].status_marker_from_source === "BGM"
    ) {
      codes.push("SOURCE_MARKER_BGM");
      reasons.push("Penanda BGM dari sumber — perlu review bidan");
      review = true;
    }

    // Tinggi badan: hanya dianggap layanan terlewat bila sumber memang
    // mencatat tinggi untuk anak ini di bulan lain. Register yang tidak punya
    // kolom tinggi tidak boleh membuat semua anak terflag selamanya.
    const currentRow = rows
      .filter((r) => r.period_label === input.period)
      .at(-1);
    const hadHeightBefore = rows.some(
      (r) => r.period_label < input.period && r.height_cm != null,
    );
    if (currentRow && currentRow.height_cm == null && hadHeightBefore) {
      score += w.heightNotMeasured;
      codes.push("HEIGHT_NOT_MEASURED");
      reasons.push(
        `Tinggi badan belum tercatat pada penimbangan ${input.period} (sumber mencatat tinggi di bulan lain)`,
      );
    }

    const missed = missedImm.get(child.id) ?? [];
    if (missed.length > 0) {
      score += w.immunizationMissed;
      codes.push("IMMUNIZATION_MISSED");
      reasons.push(
        `Imunisasi terlewat menurut catatan sumber: ${missed.join(", ")}`,
      );
    }

    const due = dueImm.get(child.id) ?? [];
    if (due.length > 0) {
      score += w.immunizationDue;
      codes.push("IMMUNIZATION_DUE");
      reasons.push(
        `Imunisasi ${due.join(", ")} jatuh tempo menurut jadwal sumber`,
      );
    }

    if (
      ageMonths(child.date_of_birth, periodEndApprox) < 12 &&
      codes.some((c) => c !== "SOURCE_MARKER_BGM")
    ) {
      score += w.ageUnder12;
      codes.push("AGE_UNDER_12MO");
    }

    if (codes.length > 0) {
      flags.push({
        child_id: child.id,
        child_alias: child.child_alias,
        codes,
        reasons,
        priority_score: Math.min(score, 100),
        needs_midwife_review: review,
      });
    }
  }

  return flags.sort((a, b) => b.priority_score - a.priority_score);
}

export function computeSKDN(input: {
  children: { has_kia_book: number | boolean }[];
  measurements: MeasurementInput[];
  period: string;
}): {
  S: number;
  K: number;
  D: number;
  N: number;
  dPerS: number | null;
  dPerK: number | null;
  nPerD: number | null;
} {
  const S = input.children.length;
  const K = input.children.filter((c) => Number(c.has_kia_book) === 1).length;
  const byChild = new Map<string, MeasurementInput[]>();
  for (const m of input.measurements) {
    const arr = byChild.get(m.child_id) ?? [];
    arr.push(m);
    byChild.set(m.child_id, arr);
  }
  let D = 0;
  let N = 0;
  for (const arr of byChild.values()) {
    arr.sort((a, b) => a.measured_date.localeCompare(b.measured_date));
    const idx = arr.findIndex((r) => r.period_label === input.period);
    if (idx >= 0) {
      D++;
      if (idx > 0 && arr[idx].weight_kg > arr[idx - 1].weight_kg) N++;
    }
  }
  return {
    S,
    K,
    D,
    N,
    dPerS: S ? Math.round((D / S) * 1000) / 10 : null,
    dPerK: K ? Math.round((D / K) * 1000) / 10 : null,
    nPerD: D ? Math.round((N / D) * 1000) / 10 : null,
  };
}
