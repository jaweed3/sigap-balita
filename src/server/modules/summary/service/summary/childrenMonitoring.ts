import {
  latestCycle,
  listReferralsForCycle,
  listTasksForCycle,
} from "@server/modules/cycles/repository/cycles";
import {
  immunizationCountsByChild,
  listChildIds,
  listChildRtList,
  listChildrenFiltered,
  listLatestMeasurementsPerChild,
} from "@server/modules/children/repository/children";
import { findPosyandu } from "@server/modules/shared/repository/posyandus";
import {
  assessMeasurements,
  attentionReasons,
} from "@server/modules/children/domain/growth";
import { paginate } from "@server/modules/shared/domain/pagination";
import type { UserRow } from "@server/modules/users/repository/users";
import {
  enrichReferral,
  parse,
} from "@server/modules/summary/service/summary/shared";

/**
 * DTO satu baris daftar: hanya yang benar-benar dirender baris (nama,
 * usia, RT, penimbangan terakhir, chip perhatian, penanda register WA).
 * Riwayat & profil lengkap ada di `getChildDetail`.
 */
function toChildListItem(c: any) {
  return {
    id: c.id,
    child_alias: c.child_alias,
    child_name: c.child_name,
    date_of_birth: c.date_of_birth,
    sex: c.sex,
    mother_name: c.mother_name,
    rt_rw: c.rt_rw,
    dasawisma: c.dasawisma,
    has_kia_book: c.has_kia_book,
    latest_measurement: c.latest_measurement,
    immunization_counts: c.immunization_counts,
    needs_attention: c.needs_attention,
    attention_reasons: c.attention_reasons,
    has_pending_register: c.pending_register_json != null,
  };
}

export interface ChildrenQuery {
  page?: number;
  perPage?: number;
  q?: string;
  rt?: string;
  status?: "all" | "attention" | "ok";
}

/**
 * Daftar ibu & balita untuk monitor bidan — difilter, dinilai, dan
 * dipaginasi di server. Client hanya mengirim query (cari/RT/status/halaman)
 * dan me-render DTO yang sudah memuat penilaian per penimbangan,
 * alasan perhatian, dan hitungan imunisasi.
 *
 * Batas list vs detail: respons list hanya berisi field tampilan baris
 * (`toChildListItem`) — BUKAN riwayat penimbangan/imunisasi penuh dan
 * bukan field profil sensitif (telepon, riwayat kesehatan, JSON register
 * WA tertunda). Semua itu hanya dikirim `getChildDetail` saat modal
 * detail dibuka. Dulu list membawa semua itu (±13 KB/anak).
 *
 * Read path (UNIDA-521): filter q/RT di SQL, penimbangan hanya 2
 * terakhir per anak, imunisasi hanya hitungan agregat. Total perhatian
 * dihitung dari agregat ringan yang sama untuk semua anak.
 */
export function getChildrenMonitoring(
  user: UserRow,
  query: ChildrenQuery = {},
) {
  const posyanduId = user.posyandu_id;
  const cycle = latestCycle(posyanduId);
  const tasks = cycle
    ? listTasksForCycle(cycle.id).map((t) => ({
        ...t,
        reason_flags: parse(t.reason_flags),
      }))
    : [];
  const posyandu = findPosyandu(posyanduId);
  const referrals = cycle ? listReferralsForCycle(cycle.id) : [];
  const taskByChild = new Map<string, any>();
  for (const t of tasks) taskByChild.set(t.child_id, t);
  const refByChild = new Map<string, any>();
  for (const r of referrals) refByChild.set(r.child_id, r);

  const missedPseudo = (missed: number) =>
    Array.from({ length: missed }, () => ({ dose_status: "MISSED" }));

  // Total global dari agregat ringan (latest-2 + hitungan imunisasi).
  const allIds = listChildIds(posyanduId);
  const allMeas = listLatestMeasurementsPerChild(posyanduId);
  const measAllByChild = new Map<string, typeof allMeas>();
  for (const m of allMeas) {
    const arr = measAllByChild.get(m.child_id) ?? [];
    arr.push(m);
    measAllByChild.set(m.child_id, arr);
  }
  const countsAll = immunizationCountsByChild(posyanduId);
  let attentionTotal = 0;
  for (const id of allIds) {
    const reasons = attentionReasons({
      measurements: measAllByChild.get(id) ?? [],
      immunizations: missedPseudo(countsAll.get(id)?.missed ?? 0),
      hasActiveTask: taskByChild.has(id),
      hasActiveReferral: refByChild.has(id),
    });
    if (reasons.length > 0) attentionTotal++;
  }

  // Kandidat halaman: filter q/RT didorong ke SQL.
  const children = listChildrenFiltered(posyanduId, {
    q: query.q,
    rt: query.rt,
  });
  const candidateIds = children.map((c) => c.id);
  const measurements = listLatestMeasurementsPerChild(posyanduId, candidateIds);
  const measByChild = new Map<string, typeof measurements>();
  for (const m of measurements) {
    const arr = measByChild.get(m.child_id) ?? [];
    arr.push(m);
    measByChild.set(m.child_id, arr);
  }
  const counts = immunizationCountsByChild(posyanduId, candidateIds);

  const all = children.map((c) => {
    const mList = measByChild.get(c.id) ?? [];
    const childCounts = counts.get(c.id) ?? {
      given: 0,
      missed: 0,
      due: 0,
      total: 0,
    };
    const assessed = assessMeasurements(mList);
    const latest = assessed.length > 0 ? assessed[assessed.length - 1] : null;
    const prev = assessed.length > 1 ? assessed[assessed.length - 2] : null;
    const reasons = attentionReasons({
      measurements: mList,
      immunizations: missedPseudo(childCounts.missed),
      hasActiveTask: taskByChild.has(c.id),
      hasActiveReferral: refByChild.has(c.id),
    });
    const activeRef = refByChild.get(c.id);
    return {
      ...c,
      latest_measurement: latest,
      prev_measurement: prev,
      measurements: assessed,
      immunizations: [],
      immunization_counts: childCounts,
      active_task: taskByChild.get(c.id) ?? null,
      active_referral: activeRef
        ? enrichReferral(activeRef, posyandu?.puskesmas_name ?? null)
        : null,
      needs_attention: reasons.length > 0,
      attention_reasons: reasons,
    };
  });

  const status = query.status ?? "all";
  const filtered = all.filter((c) => {
    if (status === "attention" && !c.needs_attention) return false;
    if (status === "ok" && c.needs_attention) return false;
    return true;
  });

  const page = paginate(
    filtered,
    query.page ?? 1,
    Math.min(50, Math.max(1, query.perPage ?? 10)),
  );
  return {
    children: page.items.map(toChildListItem),
    pagination: {
      page: page.page,
      perPage: page.perPage,
      totalPages: page.totalPages,
      total: page.total,
      from: page.from,
      to: page.to,
    },
    totals: {
      all: allIds.length,
      attention: attentionTotal,
      ok: allIds.length - attentionTotal,
    },
    rt_list: listChildRtList(posyanduId),
  };
}
