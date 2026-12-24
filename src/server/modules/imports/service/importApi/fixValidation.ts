import type { ImportCsvKind } from "@server/modules/imports/domain/importNormalize";
import {
  validateChildImportRow,
  validateImmunizationImportRow,
  validateMeasurementImportRow,
} from "@server/modules/imports/domain/importValidation";
import type {
  ImportRowVerdict,
  ImportVerdict,
} from "@server/modules/imports/repository/imports";
import {
  parseRowPayload,
  type ApplyCtx,
} from "@server/modules/imports/service/importApi/applyRows";

export interface FixedRowVerdict {
  verdict: ImportVerdict;
  code: string | null;
  message: string | null;
}

export function validateFixedRow(args: {
  kind: ImportCsvKind;
  normalized: Record<string, string>;
  todayIso: string;
  ctx: ApplyCtx;
  allRows: ImportRowVerdict[];
}): FixedRowVerdict {
  const { kind, normalized, todayIso, ctx, allRows } = args;
  let verdict: ImportVerdict = "ACCEPTED";
  let code: string | null = null;
  let message: string | null = null;

  const acceptedPayloads = (file: string) =>
    allRows
      .filter((r) => r.source_file === file && r.verdict === "ACCEPTED")
      .map((r) => parseRowPayload(r.payload));

  if (kind === "children") {
    const issue = validateChildImportRow(normalized, todayIso);
    if (issue) {
      verdict = "REJECTED";
      code = issue.code;
      message = issue.message;
    } else {
      const alias = normalized.child_alias.trim();
      const clash = acceptedPayloads("children.csv").some(
        (p) => (p.child_alias ?? "").trim() === alias,
      );
      if (clash) {
        verdict = "DUPLICATE";
        code = "DUPLICATE_CHILD";
        message = `Alias ${alias} sudah diterima sebagai baris lain di impor ini — baris ini dilewati.`;
      } else if (ctx.childByAlias.has(alias)) {
        code = "UPDATED";
      }
    }
  } else if (kind === "measurements") {
    const issue = validateMeasurementImportRow(normalized);
    if (issue) {
      verdict = "REJECTED";
      code = issue.code;
      message = issue.message;
    } else {
      const alias = (normalized.child_alias ?? "").trim();
      const knownAliases = new Set([
        ...ctx.childIdByAlias.keys(),
        ...acceptedPayloads("children.csv").map((p) =>
          (p.child_alias ?? "").trim(),
        ),
      ]);
      if (!knownAliases.has(alias)) {
        verdict = "REJECTED";
        code = "UNKNOWN_CHILD";
        message = `Alias anak tidak dikenal: ${normalized.child_alias}`;
      } else {
        const source = normalized.source?.trim() || "POSYANDU";
        const key = `${alias}|${normalized.measured_date.trim()}|${source}`;
        const clash = acceptedPayloads("measurements.csv").some(
          (p) =>
            `${(p.child_alias ?? "").trim()}|${(p.measured_date ?? "").trim()}|${p.source?.trim() || "POSYANDU"}` ===
            key,
        );
        if (clash) {
          verdict = "DUPLICATE";
          code = "DUPLICATE_MEASUREMENT";
          message = `Penimbangan ${alias} tanggal ${normalized.measured_date.trim()} sudah diterima sebagai baris lain di impor ini — baris ini dilewati.`;
        }
      }
    }
  } else {
    const issue = validateImmunizationImportRow(normalized);
    if (issue) {
      verdict = "REJECTED";
      code = issue.code;
      message = issue.message;
    } else {
      const alias = (normalized.child_alias ?? "").trim();
      const knownAliases = new Set([
        ...ctx.childIdByAlias.keys(),
        ...acceptedPayloads("children.csv").map((p) =>
          (p.child_alias ?? "").trim(),
        ),
      ]);
      if (!knownAliases.has(alias)) {
        verdict = "REJECTED";
        code = "UNKNOWN_CHILD";
        message = `Alias anak tidak dikenal: ${normalized.child_alias}`;
      } else {
        const key = `${alias}|${normalized.antigen.trim()}|${normalized.due_date?.trim() || ""}`;
        const clash = acceptedPayloads("immunizations.csv").some(
          (p) =>
            `${(p.child_alias ?? "").trim()}|${(p.antigen ?? "").trim()}|${p.due_date?.trim() || ""}` ===
            key,
        );
        if (clash) {
          verdict = "DUPLICATE";
          code = "DUPLICATE_IMMUNIZATION";
          message = `Imunisasi ${normalized.antigen.trim()} untuk ${alias} sudah diterima sebagai baris lain di impor ini — baris ini dilewati.`;
        }
      }
    }
  }
  return { verdict, code, message };
}
