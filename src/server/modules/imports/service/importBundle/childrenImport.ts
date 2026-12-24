import { uuid } from "@server/infrastructure/db";
import { validateChildImportRow } from "@server/modules/imports/domain/importValidation";
import {
  childFieldsFromPayload,
  parseRows,
} from "@server/modules/imports/service/importBundle/payload";
import type { BundleContext } from "@server/modules/imports/service/importBundle/types";
import {
  recordAccepted,
  recordDuplicate,
  recordRejected,
} from "@server/modules/imports/service/importBundle/verdicts";

export function importChildren(ctx: BundleContext): void {
  const children = parseRows(ctx.childrenCsv, "children");
  const seenChildAliases = new Set<string>();
  children.forEach((c, i) => {
    const rowNo = i + 2;
    const issue = validateChildImportRow(c, ctx.todayIso);
    if (issue) {
      recordRejected(
        ctx,
        "children",
        "children.csv",
        rowNo,
        c,
        issue.code,
        issue.message,
      );
      return;
    }
    const alias = c.child_alias.trim();
    if (seenChildAliases.has(alias)) {
      recordDuplicate(
        ctx,
        "children",
        "children.csv",
        rowNo,
        c,
        "DUPLICATE_CHILD",
        `Alias ${alias} muncul lebih dari sekali dalam file — baris ini dilewati`,
      );
      return;
    }
    seenChildAliases.add(alias);
    const existing = ctx.existingChildrenByAlias.get(alias);
    const incoming = childFieldsFromPayload(c, alias, existing);
    if (existing) {
      ctx.childIdByAlias.set(alias, existing.id);
      const changed = (
        [
          "child_name",
          "date_of_birth",
          "sex",
          "mother_name",
          "mother_phone",
          "rt_rw",
          "dasawisma",
          "has_kia_book",
          "birth_weight_kg",
          "status",
        ] as const
      ).filter((k) => incoming[k] !== existing[k]);
      ctx.files.children.accepted++;
      if (changed.length === 0) {
        recordAccepted(
          ctx,
          "children",
          "children.csv",
          rowNo,
          c,
          "UNCHANGED",
          "Sudah tercatat sama dari impor sebelumnya — tidak diubah.",
        );
      } else if (existing.profile_source === "MANUAL") {
        // Profil diubah manual bidan/kader: nilai file tidak menimpa
        // senyap-senyap (UJI-02) — bidan memutuskan lewat edit profil.
        recordAccepted(
          ctx,
          "children",
          "children.csv",
          rowNo,
          c,
          "CONFLICT_MANUAL",
          `Profil sudah diubah manual: ${changed.join(", ")} berbeda dari file — catatan aplikasi dipertahankan, tidak ditimpa.`,
        );
      } else {
        ctx.childUpdateDrafts.push({
          id: existing.id,
          fields: incoming,
        });
        recordAccepted(
          ctx,
          "children",
          "children.csv",
          rowNo,
          c,
          "UPDATED",
          `Profil diperbarui dari impor sebelumnya: ${changed.join(", ")}.`,
        );
      }
      return;
    }
    const id = uuid();
    ctx.childIdByAlias.set(alias, id);
    ctx.childDrafts.push({
      id,
      posyandu_id: ctx.posyanduId,
      child_alias: alias,
      ...incoming,
      pending_register_json: null,
      pending_register_at: null,
      created_at: ctx.now,
      updated_at: ctx.now,
    });
    ctx.files.children.accepted++;
    recordAccepted(ctx, "children", "children.csv", rowNo, c);
  });
}
