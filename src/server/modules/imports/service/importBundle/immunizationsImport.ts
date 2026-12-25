import { uuid } from "@server/infrastructure/db";
import { validateImmunizationImportRow } from "@server/modules/imports/domain/importValidation";
import { parseRows } from "@server/modules/imports/service/importBundle/payload";
import type { BundleContext } from "@server/modules/imports/service/importBundle/types";
import {
  recordAccepted,
  recordDuplicate,
  recordRejected,
} from "@server/modules/imports/service/importBundle/verdicts";

export function importImmunizations(ctx: BundleContext): void {
  const seenImmunizationKeys = new Set<string>();
  parseRows(ctx.immunizationsCsv, "immunizations").forEach((im, i) => {
    const rowNo = i + 2;
    const issue = validateImmunizationImportRow(im);
    if (issue) {
      recordRejected(
        ctx,
        "immunizations",
        "immunizations.csv",
        rowNo,
        im,
        issue.code,
        issue.message,
      );
      return;
    }
    const alias = (im.child_alias ?? "").trim();
    const childId = ctx.childIdByAlias.get(alias);
    if (!childId) {
      recordRejected(
        ctx,
        "immunizations",
        "immunizations.csv",
        rowNo,
        im,
        "UNKNOWN_CHILD",
        `Alias anak tidak dikenal: ${im.child_alias}`,
      );
      return;
    }
    const antigen = im.antigen.trim();
    const dueDate = im.due_date?.trim() || null;
    const key = `${childId}|${antigen}|${dueDate ?? ""}`;
    if (seenImmunizationKeys.has(key)) {
      recordDuplicate(
        ctx,
        "immunizations",
        "immunizations.csv",
        rowNo,
        im,
        "DUPLICATE_IMMUNIZATION",
        `Imunisasi ${antigen} untuk ${alias} muncul lebih dari sekali di file ini — baris ini dilewati`,
      );
      return;
    }
    seenImmunizationKeys.add(key);
    const existingImm = ctx.existingImmunizationsByKey.get(key);
    if (existingImm) {
      // Tanggal/tempat kosong di file tidak menghapus nilai lama.
      const incomingDateGiven =
        im.date_given?.trim() || existingImm.date_given || null;
      const incomingPlace = im.place?.trim() || existingImm.place || null;
      const changed: string[] = [];
      if (existingImm.dose_status !== im.dose_status)
        changed.push("dose_status");
      if ((existingImm.date_given ?? null) !== incomingDateGiven)
        changed.push("date_given");
      if ((existingImm.place ?? null) !== incomingPlace) changed.push("place");
      ctx.files.immunizations.accepted++;
      if (changed.length === 0) {
        recordAccepted(
          ctx,
          "immunizations",
          "immunizations.csv",
          rowNo,
          im,
          "UNCHANGED",
          "Imunisasi sudah tercatat sama — tidak diubah.",
        );
      } else if (existingImm.source === "MANUAL") {
        // Status ditandai bidan manual: file lama tidak boleh menimpanya
        // senyap-senyap (UJI-02) — konflik tampil di Validasi Impor.
        recordAccepted(
          ctx,
          "immunizations",
          "immunizations.csv",
          rowNo,
          im,
          "CONFLICT_MANUAL",
          `Catatan bidan (${existingImm.dose_status}) berbeda dari file (${im.dose_status}) — catatan bidan dipertahankan, tidak ditimpa.`,
        );
      } else {
        ctx.immunizationUpdateDrafts.push({
          id: existingImm.id,
          dose_status: im.dose_status,
          date_given: incomingDateGiven,
          place: incomingPlace,
        });
        recordAccepted(
          ctx,
          "immunizations",
          "immunizations.csv",
          rowNo,
          im,
          "UPDATED",
          `Imunisasi diperbarui: ${changed.join(", ")}.`,
        );
      }
      return;
    }
    ctx.immunizationDrafts.push({
      id: uuid(),
      posyandu_id: ctx.posyanduId,
      child_id: childId,
      import_run_id: ctx.importRunId,
      antigen,
      dose_status: im.dose_status,
      date_given: im.date_given?.trim() || null,
      due_date: dueDate,
      place: im.place || null,
      created_at: ctx.now,
    });
    ctx.files.immunizations.accepted++;
    recordAccepted(ctx, "immunizations", "immunizations.csv", rowNo, im);
  });
}
