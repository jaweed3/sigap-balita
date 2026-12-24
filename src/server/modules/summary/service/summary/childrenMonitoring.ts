import {
  latestCycle,
  listReferralsForCycle,
  listTasksForCycle,
} from "@server/modules/cycles/repository/cycles";
import {
  listChildren,
  listImmunizations,
  listMeasurements,
} from "@server/modules/children/repository/children";
import { findPosyandu } from "@server/modules/shared/repository/posyandus";
import {
  assessMeasurements,
  attentionReasons,
  immunizationCounts,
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
 * Catatan Fase 2C (belum dikerjakan — benchmark dulu): fungsi ini memuat
 * seluruh balita+penimbangan+imunisasi posyandu, menilai semuanya, baru
 * memaginasi. Benchmark scripts/bench-api.ts pada 48 balita: median
 * ±6–10ms — belum concerning. Bila skala membesar (ratusan+ balita),
 * rencana pushdown: `attentionReasons` dan penilaian daftar hanya butuh
 * 2 penimbangan terakhir per anak, jadi hitung ringkasan dari agregat
 * SQL (latest-2 + jumlah per dose_status + EXISTS tugas/rujukan),
 * filter/paginasi id-nya, lalu ambil DTO halaman aktif saja.
 */
export function getChildrenMonitoring(
  user: UserRow,
  query: ChildrenQuery = {},
) {
  const children = listChildren(user.posyandu_id);
  const measurements = listMeasurements(user.posyandu_id);
  const immunizations = listImmunizations(user.posyandu_id);
  const cycle = latestCycle(user.posyandu_id);
  const tasks = cycle
    ? listTasksForCycle(cycle.id).map((t) => ({
        ...t,
        reason_flags: parse(t.reason_flags),
      }))
    : [];
  const posyandu = findPosyandu(user.posyandu_id);
  const referrals = cycle ? listReferralsForCycle(cycle.id) : [];

  const measByChild = new Map<string, typeof measurements>();
  for (const m of measurements) {
    const arr = measByChild.get(m.child_id) ?? [];
    arr.push(m);
    measByChild.set(m.child_id, arr);
  }
  const immByChild = new Map<string, typeof immunizations>();
  for (const im of immunizations) {
    const arr = immByChild.get(im.child_id) ?? [];
    arr.push(im);
    immByChild.set(im.child_id, arr);
  }
  const taskByChild = new Map<string, any>();
  for (const t of tasks) taskByChild.set(t.child_id, t);
  const refByChild = new Map<string, any>();
  for (const r of referrals) refByChild.set(r.child_id, r);

  const all = children.map((c) => {
    const mList = measByChild.get(c.id) ?? [];
    const iList = immByChild.get(c.id) ?? [];
    const assessed = assessMeasurements(mList);
    const latest = assessed.length > 0 ? assessed[assessed.length - 1] : null;
    const prev = assessed.length > 1 ? assessed[assessed.length - 2] : null;
    const reasons = attentionReasons({
      measurements: mList,
      immunizations: iList,
      hasActiveTask: taskByChild.has(c.id),
      hasActiveReferral: refByChild.has(c.id),
    });
    const activeRef = refByChild.get(c.id);
    return {
      ...c,
      latest_measurement: latest,
      prev_measurement: prev,
      measurements: assessed,
      immunizations: iList,
      immunization_counts: immunizationCounts(iList),
      active_task: taskByChild.get(c.id) ?? null,
      active_referral: activeRef
        ? enrichReferral(activeRef, posyandu?.puskesmas_name ?? null)
        : null,
      needs_attention: reasons.length > 0,
      attention_reasons: reasons,
    };
  });

  const q = (query.q ?? "").trim().toLowerCase();
  const rt = query.rt ?? "ALL";
  const status = query.status ?? "all";
  const filtered = all.filter((c) => {
    if (rt !== "ALL" && c.rt_rw !== rt) return false;
    if (status === "attention" && !c.needs_attention) return false;
    if (status === "ok" && c.needs_attention) return false;
    if (!q) return true;
    return `${c.child_name ?? ""} ${c.mother_name ?? ""} ${c.child_alias ?? ""} ${c.rt_rw ?? ""}`
      .toLowerCase()
      .includes(q);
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
      all: all.length,
      attention: all.filter((c) => c.needs_attention).length,
      ok: all.filter((c) => !c.needs_attention).length,
    },
    rt_list: [...new Set(all.map((c) => c.rt_rw).filter(Boolean))].sort(),
  };
}
