import {
  listChildren,
  listImmunizations,
} from "@server/modules/children/repository/children";
import { immunizationCounts } from "@server/modules/children/domain/growth";
import { paginate } from "@server/modules/shared/domain/pagination";
import type { UserRow } from "@server/modules/users/repository/users";

export interface VaccinationQuery {
  page?: number;
  perPage?: number;
  q?: string;
  filter?: "all" | "missed" | "incomplete";
}

/**
 * Papan Vaksinasi: satu halaman khusus mengelola status vaksin per balita.
 * Server yang memfilter/memaginasi dan menghitung ringkasan per anak;
 * client me-render chip per antigen dari `dose_status` + `immunization_counts`
 * dan mengirim perubahan lewat POST /children/:id/immunizations/:id/status.
 *
 * Catatan Fase 2C (belum dikerjakan — benchmark dulu): semua balita +
 * imunisasi dimuat untuk menghitung counts & filter, baru dipaginasi.
 * Pada skala seed median ±7ms (scripts/bench-api.ts). Bila membesar,
 * counts/filter pindah ke agregat SQL per anak (`GROUP BY dose_status`)
 * dan baris imunisasi hanya diambil untuk halaman aktif (`child_id IN`).
 */
export function getVaccinationBoard(
  user: UserRow,
  query: VaccinationQuery = {},
) {
  const children = listChildren(user.posyandu_id);
  const immunizations = listImmunizations(user.posyandu_id);

  const immByChild = new Map<string, typeof immunizations>();
  for (const im of immunizations) {
    const arr = immByChild.get(im.child_id) ?? [];
    arr.push(im);
    immByChild.set(im.child_id, arr);
  }

  const all = children.map((c) => {
    const iList = immByChild.get(c.id) ?? [];
    return {
      id: c.id,
      child_alias: c.child_alias,
      child_name: c.child_name,
      date_of_birth: c.date_of_birth,
      sex: c.sex,
      mother_name: c.mother_name,
      rt_rw: c.rt_rw,
      has_kia_book: c.has_kia_book,
      // Papan butuh baris imunisasi untuk chip & edit status, tapi hanya
      // field tampilannya — provenans/impor (posyandu_id, import_run_id,
      // edited_*, created_at) tidak dikirim ke client.
      immunizations: iList.map((im) => ({
        id: im.id,
        antigen: im.antigen,
        dose_status: im.dose_status,
        date_given: im.date_given,
        due_date: im.due_date,
        place: im.place,
      })),
      immunization_counts: immunizationCounts(iList),
    };
  });

  const q = (query.q ?? "").trim().toLowerCase();
  const filter = query.filter ?? "all";
  const filtered = all.filter((c) => {
    if (filter === "missed" && c.immunization_counts.missed === 0) return false;
    if (
      filter === "incomplete" &&
      c.immunization_counts.missed === 0 &&
      c.immunization_counts.due === 0
    )
      return false;
    if (!q) return true;
    return `${c.child_name ?? ""} ${c.mother_name ?? ""} ${c.child_alias ?? ""} ${c.rt_rw ?? ""}`
      .toLowerCase()
      .includes(q);
  });

  const page = paginate(
    filtered,
    query.page ?? 1,
    Math.min(15, Math.max(1, query.perPage ?? 10)),
  );
  return {
    children: page.items,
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
      with_missed: all.filter((c) => c.immunization_counts.missed > 0).length,
      incomplete: all.filter(
        (c) =>
          c.immunization_counts.missed > 0 || c.immunization_counts.due > 0,
      ).length,
      immunization: immunizationCounts(immunizations),
    },
  };
}
