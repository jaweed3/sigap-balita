/**
 * Konteks kerja agen untuk titik keputusan bidan/kader — fungsi murni
 * bersama client & server (tanpa dependensi runtime):
 *  - taskContextLine: ringkasan 1–2 kalimat per anak dari kode pindaian,
 *    dibaca bidan SEBELUM klik Setujui/Tunda.
 *  - kaderRtLoad: beban tugas aktif per RT + saran pindah tugas bila
 *    satu kader menanggung jauh di atas rata-rata.
 *  - rtCoverageDrop: RT dengan penurunan cakupan timbang terbesar
 *    dibanding periode sebelumnya (untuk ringkasan eksekutif).
 */

export interface ReasonFlagLike {
  code: string;
  detail?: string;
}

function antigenTail(flags: ReasonFlagLike[], code: string): string | null {
  const f = flags.find((x) => x.code === code);
  if (!f?.detail) return null;
  const tail = f.detail.split(":").pop()?.trim();
  return tail && tail !== f.code ? tail : null;
}

function missedAntigens(flags: ReasonFlagLike[]): string | null {
  return antigenTail(flags, "IMMUNIZATION_MISSED");
}

export function taskContextLine(
  flags: ReasonFlagLike[],
  priorityScore: number,
): string {
  const parts: string[] = [];
  if (flags.some((f) => f.code === "WEIGHT_NOT_UP")) {
    parts.push("berat badan stagnan/turun dari penimbangan sebelumnya");
  }
  const antigens = missedAntigens(flags);
  if (flags.some((f) => f.code === "IMMUNIZATION_MISSED")) {
    parts.push(
      antigens
        ? `imunisasi ${antigens} tertinggal`
        : "terdapat imunisasi tertinggal",
    );
  }
  if (flags.some((f) => f.code === "IMMUNIZATION_DUE")) {
    const due = antigenTail(flags, "IMMUNIZATION_DUE");
    parts.push(
      due ? `imunisasi ${due} jatuh tempo` : "terdapat imunisasi jatuh tempo",
    );
  }
  const streak = flags.find((f) => f.code === "ABSENT_STREAK");
  if (streak) {
    const months = streak.detail?.match(/(\d+)\s*bulan/)?.[1];
    parts.push(
      months
        ? `absen timbang ${months} bulan beruntun`
        : "absen timbang beruntun",
    );
  } else if (flags.some((f) => f.code === "ABSENT_CURRENT")) {
    parts.push("belum tercatat ditimbang bulan ini");
  }
  if (flags.some((f) => f.code === "HEIGHT_NOT_MEASURED")) {
    parts.push("tinggi badan belum diukur bulan ini");
  }
  if (flags.some((f) => f.code === "SOURCE_MARKER_BGM")) {
    parts.push("penanda BGM dari sumber perlu diverifikasi bidan");
  }
  if (flags.some((f) => f.code === "AGE_UNDER_12MO")) {
    parts.push("belum berusia 12 bulan");
  }

  const rec =
    priorityScore >= 45
      ? "Disarankan kunjungan rumah minggu ini."
      : priorityScore >= 25
        ? "Disarankan kunjungan pada siklus ini."
        : "Dapat dijadwalkan kunjungan bila kader tersedia.";

  if (parts.length === 0) return `Ada layanan terlewat dari register. ${rec}`;
  const joined = parts.join(", ");
  return `${joined.charAt(0).toUpperCase()}${joined.slice(1)}. ${rec}`;
}

export interface RtTaskLike {
  rt_rw: string;
  assigned_kader_id: string;
  status: string;
}

export interface KaderAssignmentLike {
  kader_user_id: string;
  rt_rw: string;
}

export interface RtLoadRow {
  rt_rw: string;
  pending: number;
  kader_user_id: string | null;
  kader_label: string | null;
  kader_total_load: number;
  suggestion: string | null;
}

const ACTIONABLE = new Set([
  "PENDING_MIDWIFE_APPROVAL",
  "APPROVED",
  "ASSIGNED",
  "IN_PROGRESS",
  "RESCHEDULED",
]);

/**
 * Beban per RT dari tugas yang belum selesai. Bila kader wilayah satu RT
 * menanggung jauh di atas rata-rata kader lain, usulkan pindah sebagian
 * tugas ke kader dengan beban terendah (keputusan tetap bidan).
 */
export function kaderRtLoad(
  tasks: RtTaskLike[],
  assignments: KaderAssignmentLike[],
  labelFor: (kaderId: string) => string | null,
): RtLoadRow[] {
  const active = tasks.filter((t) => ACTIONABLE.has(t.status));
  const loadByKader = new Map<string, number>();
  for (const t of active)
    loadByKader.set(
      t.assigned_kader_id,
      (loadByKader.get(t.assigned_kader_id) ?? 0) + 1,
    );
  const kaderIds = [
    ...new Set([
      ...assignments.map((a) => a.kader_user_id),
      ...loadByKader.keys(),
    ]),
  ];
  const avg =
    active.length && kaderIds.length ? active.length / kaderIds.length : 0;

  const byRt = new Map<string, RtTaskLike[]>();
  for (const t of active) byRt.set(t.rt_rw, [...(byRt.get(t.rt_rw) ?? []), t]);

  const kaderForRt = (rt: string) =>
    assignments.find((a) => a.rt_rw === rt)?.kader_user_id ?? null;

  return [...byRt.entries()]
    .map(([rt_rw, rtTasks]) => {
      const assignedCounts = new Map<string, number>();
      for (const t of rtTasks)
        assignedCounts.set(
          t.assigned_kader_id,
          (assignedCounts.get(t.assigned_kader_id) ?? 0) + 1,
        );
      const modeKader =
        [...assignedCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ??
        null;
      const kaderId = kaderForRt(rt_rw) ?? modeKader;
      const load = kaderId ? (loadByKader.get(kaderId) ?? 0) : 0;

      let suggestion: string | null = null;
      if (
        kaderIds.length >= 2 &&
        kaderId &&
        rtTasks.length >= 3 &&
        load > avg + 2
      ) {
        const least = kaderIds
          .filter((id) => id !== kaderId)
          .map((id) => ({ id, load: loadByKader.get(id) ?? 0 }))
          .sort((a, b) => a.load - b.load)[0];
        if (least) {
          const move = Math.max(1, rtTasks.length - Math.ceil(avg));
          const leastLabel = labelFor(least.id) ?? "kader lain";
          suggestion = `Pertimbangkan pindahkan ~${move} kunjungan ${rt_rw} ke ${leastLabel} (beban mereka ${least.load}, rata-rata kader ${Math.round(avg)})`;
        }
      }
      return {
        rt_rw,
        pending: rtTasks.length,
        kader_user_id: kaderId,
        kader_label: kaderId ? labelFor(kaderId) : null,
        kader_total_load: load,
        suggestion,
      };
    })
    .sort((a, b) => b.pending - a.pending);
}

export interface RtCoverageDrop {
  rt_rw: string;
  children: number;
  rate_now: number;
  rate_prev: number;
  drop_points: number;
}

const pct = (num: number, den: number) =>
  den ? Math.round((num / den) * 1000) / 10 : 0;

/** RT dengan penurunan cakupan penimbangan terbesar vs periode sebelumnya. */
export function rtCoverageDrop(
  children: { id: string; rt_rw: string; status: string }[],
  measurements: { child_id: string; period_label: string }[],
  period: string,
): RtCoverageDrop | null {
  const periods = [...new Set(measurements.map((m) => m.period_label))].sort();
  const idx = periods.indexOf(period);
  if (idx <= 0) return null;
  const prev = periods[idx - 1];
  const weighed = (p: string) =>
    new Set(
      measurements.filter((m) => m.period_label === p).map((m) => m.child_id),
    );
  const nowSet = weighed(period);
  const prevSet = weighed(prev);

  const byRt = new Map<
    string,
    { total: number; now: number; before: number }
  >();
  for (const c of children) {
    if (c.status !== "ACTIVE") continue;
    const row = byRt.get(c.rt_rw) ?? { total: 0, now: 0, before: 0 };
    row.total++;
    if (nowSet.has(c.id)) row.now++;
    if (prevSet.has(c.id)) row.before++;
    byRt.set(c.rt_rw, row);
  }
  let best: RtCoverageDrop | null = null;
  for (const [rt_rw, r] of byRt) {
    const rateNow = pct(r.now, r.total);
    const ratePrev = pct(r.before, r.total);
    const drop = Math.round((ratePrev - rateNow) * 10) / 10;
    if (drop > 0 && (!best || drop > best.drop_points)) {
      best = {
        rt_rw,
        children: r.total,
        rate_now: rateNow,
        rate_prev: ratePrev,
        drop_points: drop,
      };
    }
  }
  return best;
}
