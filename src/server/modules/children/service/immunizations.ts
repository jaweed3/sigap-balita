// Pencatatan imunisasi oleh bidan: tambah antigen baru & ubah status satu antigen.
import { nowIso, uuid } from "@server/infrastructure/db";
import {
  getChild,
  getImmunization,
  insertImmunization,
  listImmunizationsByChild,
  updateImmunizationStatus,
} from "@server/modules/children/repository/children";
import { parseIndonesianDate } from "@server/modules/messages/domain/parentRegister";
import { findPosyandu } from "@server/modules/shared/repository/posyandus";
import {
  matchCatalogAntigen,
  resolveAntigenCatalog,
} from "@shared/vaccineCatalog";
import { type UserRow } from "@server/modules/users/repository/users";
import { audit } from "@server/modules/shared/repository/audit";
import { DomainError } from "@server/modules/shared/service/workflow/errors";

/**
 * Bidan mencatat pemberian vaksin baru (issue #2) — antigen harus dari
 * katalog posyandu. GIVEN wajib tanggal (default hari ini); duplikat
 * antigen yang sudah GIVEN ditolak.
 */
export function addImmunization(
  actor: UserRow,
  childId: string,
  input: {
    antigen: string;
    dose_status: "GIVEN" | "DUE" | "MISSED";
    date_given?: string | null;
    due_date?: string | null;
    place?: string | null;
  },
): { id: string } {
  const child = getChild(childId, actor.posyandu_id);
  if (!child) throw new DomainError(404, "Balita tidak ditemukan");
  const catalog = resolveAntigenCatalog(
    findPosyandu(actor.posyandu_id)?.scan_config,
  );
  const antigen = matchCatalogAntigen(catalog, input.antigen);
  if (!antigen) {
    throw new DomainError(
      400,
      `Jenis vaksin "${input.antigen}" tidak ada di daftar posyandu — tambahkan dulu di pengaturan jenis vaksin`,
    );
  }
  if (
    input.dose_status !== "GIVEN" &&
    input.dose_status !== "DUE" &&
    input.dose_status !== "MISSED"
  ) {
    throw new DomainError(400, "Status vaksin tidak valid");
  }
  const parseOptDate = (
    raw: string | null | undefined,
    label: string,
  ): string | null => {
    if (raw == null || String(raw).trim() === "") return null;
    const v = parseIndonesianDate(String(raw));
    if (!v)
      throw new DomainError(400, `${label} tidak valid. Contoh: 2025-03-12`);
    return v;
  };
  let dateGiven: string | null = null;
  const dueDate = parseOptDate(input.due_date, "Tanggal jatuh tempo");
  if (input.dose_status === "GIVEN") {
    dateGiven =
      parseOptDate(input.date_given, "Tanggal diberikan") ??
      nowIso().slice(0, 10);
    if (dateGiven > nowIso().slice(0, 10))
      throw new DomainError(400, "Tanggal diberikan tidak boleh di masa depan");
  }
  const place = input.place?.trim().slice(0, 60) || null;

  const existing = listImmunizationsByChild(childId);
  const sameAntigen = existing.filter(
    (i) => i.antigen.toLowerCase() === antigen.toLowerCase(),
  );
  const givenRow = sameAntigen.find((i) => i.dose_status === "GIVEN");
  const scheduledRow = sameAntigen.find(
    (i) => i.dose_status === "DUE" || i.dose_status === "MISSED",
  );
  if (input.dose_status === "GIVEN" && givenRow) {
    throw new DomainError(
      409,
      `${antigen} untuk ${child.child_name} sudah tercatat diberikan`,
    );
  }
  if (!givenRow && scheduledRow) {
    // Antigen ini sudah terjadwal (bawaan katalog/import): pencatatan baru
    // mengonversi baris terjadwal itu, bukan membuat baris ganda.
    if (
      scheduledRow.dose_status === input.dose_status &&
      (dueDate ? scheduledRow.due_date === dueDate : !scheduledRow.due_date)
    ) {
      throw new DomainError(
        409,
        `${antigen} dengan status & jadwal yang sama sudah tercatat`,
      );
    }
    updateImmunizationStatus(
      scheduledRow.id,
      input.dose_status,
      dateGiven,
      place,
      dueDate,
      actor.id,
    );
    audit({
      posyandu_id: actor.posyandu_id,
      actor_type: "MIDWIFE",
      actor_id: actor.id,
      entity_type: "immunization",
      entity_id: scheduledRow.id,
      action: "IMMUNIZATION_CREATED",
      payload: {
        child_id: childId,
        antigen,
        dose_status: input.dose_status,
        date_given: dateGiven,
        due_date: dueDate,
        place,
        converted_from: scheduledRow.dose_status,
      },
    });
    return { id: scheduledRow.id };
  }
  if (givenRow) {
    throw new DomainError(
      409,
      `${antigen} untuk ${child.child_name} sudah tercatat diberikan`,
    );
  }
  if (
    sameAntigen.some(
      (i) =>
        i.dose_status === input.dose_status &&
        (dueDate ? i.due_date === dueDate : !dueDate),
    )
  ) {
    throw new DomainError(
      409,
      `${antigen} dengan status & jadwal yang sama sudah tercatat`,
    );
  }

  const id = uuid();
  insertImmunization({
    id,
    posyandu_id: actor.posyandu_id,
    child_id: childId,
    import_run_id: null,
    antigen,
    dose_status: input.dose_status,
    date_given: dateGiven,
    due_date: dueDate,
    place,
    source: "MANUAL",
    edited_by_user_id: actor.id,
    edited_at: nowIso(),
    created_at: nowIso(),
  });
  audit({
    posyandu_id: actor.posyandu_id,
    actor_type: "MIDWIFE",
    actor_id: actor.id,
    entity_type: "immunization",
    entity_id: id,
    action: "IMMUNIZATION_CREATED",
    payload: {
      child_id: childId,
      antigen,
      dose_status: input.dose_status,
      date_given: dateGiven,
      due_date: dueDate,
      place,
    },
  });
  return { id };
}

/**
 * Bidan mengubah status imunisasi satu antigen (custom vaksin):
 * GIVEN (sudah, tanggal diisi bila belum ada) / DUE (belum — terjadwal) / MISSED (terlewat).
 */
export function updateImmunization(
  actor: UserRow,
  childId: string,
  immunizationId: string,
  doseStatus: "GIVEN" | "DUE" | "MISSED",
  dateGiven?: string,
  place?: string | null,
): void {
  const imm = getImmunization(immunizationId, actor.posyandu_id);
  if (!imm || imm.child_id !== childId)
    throw new DomainError(404, "Catatan imunisasi tidak ditemukan");
  const parsedDate = dateGiven?.trim()
    ? parseIndonesianDate(dateGiven.trim())
    : null;
  if (dateGiven?.trim() && !parsedDate)
    throw new DomainError(
      400,
      "Tanggal diberikan tidak valid. Contoh: 2025-03-12",
    );
  const effectiveDate =
    doseStatus === "GIVEN"
      ? parsedDate || imm.date_given || nowIso().slice(0, 10)
      : null;
  const cleanPlace = place?.trim().slice(0, 60) || null;
  updateImmunizationStatus(
    immunizationId,
    doseStatus,
    effectiveDate,
    cleanPlace,
    null,
    actor.id,
  );
  audit({
    posyandu_id: actor.posyandu_id,
    actor_type: "MIDWIFE",
    actor_id: actor.id,
    entity_type: "immunization",
    entity_id: immunizationId,
    action: "IMMUNIZATION_STATUS_UPDATED",
    payload: {
      child_id: childId,
      antigen: imm.antigen,
      dose_status: doseStatus,
      date_given: effectiveDate,
    },
  });
}
