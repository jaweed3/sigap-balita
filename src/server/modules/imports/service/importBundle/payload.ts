import { parseImportCsv } from "@server/modules/imports/domain/importNormalize";
import { normalizePhone } from "@server/modules/children/domain/phone";
import type { ChildRecord } from "@server/modules/children/repository/children";

/**
 * Parse CSV impor toleran (delimiter ;/tab, header sinonim Indonesia,
 * tanggal locale, desimal koma) — normalisasi penuh di domain/importNormalize.
 */
export function parseRows(
  text: string,
  kind: "children" | "measurements" | "immunizations",
): Record<string, string>[] {
  return parseImportCsv(text, kind);
}

export type ChildImportFields = Pick<
  ChildRecord,
  | "child_name"
  | "date_of_birth"
  | "sex"
  | "mother_name"
  | "mother_phone"
  | "rt_rw"
  | "dasawisma"
  | "has_kia_book"
  | "birth_weight_kg"
  | "status"
>;

/**
 * Field anak dari payload impor (kanonis ternormalisasi), digabung dengan
 * record lama bila ada. Field opsional kosong berarti "tidak ada info di
 * file ini" — jangan hapus nilai lama (mis. nomor WA dari kader/register)
 * hanya karena kolomnya absen di ekspor bulan ini. Dipakai bersama oleh
 * `importBundle` dan perbaikan baris (`fixImportRow`).
 */
export function childFieldsFromPayload(
  c: Record<string, string>,
  alias: string,
  existing: ChildRecord | undefined,
): ChildImportFields {
  return {
    child_name:
      c.child_name_synthetic || c.child_name || existing?.child_name || alias,
    date_of_birth: c.date_of_birth.trim(),
    sex: c.sex.trim(),
    mother_name:
      c.mother_name_synthetic || c.mother_name || existing?.mother_name || null,
    mother_phone:
      normalizePhone(
        c.mother_phone_synthetic || c.mother_phone || c.phone || null,
      ) ??
      existing?.mother_phone ??
      null,
    rt_rw: c.rt_rw || c.dusunt_rt || existing?.rt_rw || "RT ?",
    dasawisma: c.dasawisma?.trim()
      ? c.dasawisma.trim()
      : (existing?.dasawisma ?? null),
    has_kia_book:
      c.has_kia_book?.trim() === ""
        ? (existing?.has_kia_book ?? 0)
        : c.has_kia_book === "YA" || c.has_kia_book === "true"
          ? 1
          : 0,
    birth_weight_kg: c.birth_weight_kg?.trim()
      ? Number(c.birth_weight_kg)
      : (existing?.birth_weight_kg ?? null),
    status: c.posyandu_status?.trim() || existing?.status || "ACTIVE",
  };
}
