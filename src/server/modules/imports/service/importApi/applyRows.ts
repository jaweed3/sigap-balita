import { uuid } from "@server/infrastructure/db";
import type { ImportCsvKind } from "@server/modules/imports/domain/importNormalize";
import {
  insertChild,
  insertImmunization,
  insertMeasurement,
  listChildren,
  listImmunizations,
  listMeasurements,
  updateChildImportFields,
  updateImmunizationImportFields,
  updateMeasurementImportFields,
  type ChildRecord,
  type ImmunizationRecord,
  type MeasurementRecord,
} from "@server/modules/children/repository/children";
import type { ImportRowVerdict } from "@server/modules/imports/repository/imports";
import { childFieldsFromPayload } from "@server/modules/imports/service/importService";

export const FILE_KIND: Record<string, ImportCsvKind> = {
  "children.csv": "children",
  "measurements.csv": "measurements",
  "immunizations.csv": "immunizations",
};

export function parseRowPayload(raw: string): Record<string, string> {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, string>;
    }
  } catch {
    // payload korup dianggap kosong — validator akan menolaknya dengan jelas
  }
  return {};
}

export interface ApplyCtx {
  posyanduId: string;
  importRunId: string;
  now: string;
  childByAlias: Map<string, ChildRecord>;
  childIdByAlias: Map<string, string>;
  measByKey: Map<string, MeasurementRecord>;
  immByKey: Map<string, ImmunizationRecord>;
}

export function buildApplyCtx(
  posyanduId: string,
  importRunId: string,
  now: string,
): ApplyCtx {
  const ctx: ApplyCtx = {
    posyanduId,
    importRunId,
    now,
    childByAlias: new Map(),
    childIdByAlias: new Map(),
    measByKey: new Map(),
    immByKey: new Map(),
  };
  for (const c of listChildren(posyanduId)) {
    ctx.childByAlias.set(c.child_alias.trim(), c);
    ctx.childIdByAlias.set(c.child_alias.trim(), c.id);
  }
  for (const m of listMeasurements(posyanduId)) {
    ctx.measByKey.set(`${m.child_id}|${m.measured_date}|${m.source}`, m);
  }
  for (const i of listImmunizations(posyanduId)) {
    ctx.immByKey.set(`${i.child_id}|${i.antigen}|${i.due_date ?? ""}`, i);
  }
  return ctx;
}

export type ApplyOutcome = { code: string | null; message: string | null };

export function applyChildPayload(
  ctx: ApplyCtx,
  payload: Record<string, string>,
): ApplyOutcome {
  const alias = (payload.child_alias ?? "").trim();
  const existing = ctx.childByAlias.get(alias);
  const fields = childFieldsFromPayload(payload, alias, existing);
  if (existing) {
    ctx.childIdByAlias.set(alias, existing.id);
    const changed = (Object.keys(fields) as (keyof typeof fields)[]).filter(
      (k) => fields[k] !== existing[k],
    );
    if (changed.length === 0) {
      return {
        code: "UNCHANGED",
        message: "Sudah tercatat sama dari impor sebelumnya — tidak diubah.",
      };
    }
    if (existing.profile_source === "MANUAL") {
      // UJI-02: jalur perbaikan/unblock tidak boleh jadi jalan tikus
      // menimpa profil manual bidan.
      return {
        code: "CONFLICT_MANUAL",
        message: `Profil sudah diubah manual: ${changed.join(", ")} berbeda dari file — catatan aplikasi dipertahankan, tidak ditimpa.`,
      };
    }
    updateChildImportFields(existing.id, fields);
    return {
      code: "UPDATED",
      message: `Profil diperbarui: ${changed.join(", ")}.`,
    };
  }
  const record: ChildRecord = {
    id: uuid(),
    posyandu_id: ctx.posyanduId,
    child_alias: alias,
    ...fields,
    pending_register_json: null,
    pending_register_at: null,
    created_at: ctx.now,
    updated_at: ctx.now,
  };
  insertChild(record);
  ctx.childByAlias.set(alias, record);
  ctx.childIdByAlias.set(alias, record.id);
  return { code: null, message: null };
}

export function applyMeasurementPayload(
  ctx: ApplyCtx,
  payload: Record<string, string>,
): ApplyOutcome | null {
  const alias = (payload.child_alias ?? "").trim();
  const childId = ctx.childIdByAlias.get(alias);
  if (!childId) return null;
  const source = payload.source?.trim() || "POSYANDU";
  const measuredDate = (payload.measured_date ?? "").trim();
  const period = payload.period?.trim() || measuredDate.slice(0, 7);
  const heightCm = payload.height_cm?.trim() ? Number(payload.height_cm) : null;
  const marker = payload.status_marker_from_source?.trim() || null;
  const weightKg = Number(payload.weight_kg);
  const key = `${childId}|${measuredDate}|${source}`;
  const existing = ctx.measByKey.get(key);
  if (existing) {
    const changed: string[] = [];
    if (existing.weight_kg !== weightKg) changed.push("weight_kg");
    if (existing.height_cm !== heightCm) changed.push("height_cm");
    if (existing.period_label !== period) changed.push("period_label");
    if ((existing.status_marker_from_source ?? null) !== marker)
      changed.push("status_marker_from_source");
    if (changed.length === 0) {
      return {
        code: "UNCHANGED",
        message: "Penimbangan sudah tercatat sama — tidak diubah.",
      };
    }
    updateMeasurementImportFields(existing.id, {
      weight_kg: weightKg,
      height_cm: heightCm,
      period_label: period,
      status_marker_from_source: marker,
    });
    return {
      code: "UPDATED",
      message: `Penimbangan diperbarui: ${changed.join(", ")}.`,
    };
  }
  const record: MeasurementRecord = {
    id: uuid(),
    posyandu_id: ctx.posyanduId,
    child_id: childId,
    import_run_id: ctx.importRunId,
    measured_date: measuredDate,
    period_label: period,
    weight_kg: weightKg,
    height_cm: heightCm,
    source,
    status_marker_from_source: marker,
    created_at: ctx.now,
  };
  insertMeasurement(record);
  ctx.measByKey.set(key, record);
  return { code: null, message: null };
}

export function applyImmunizationPayload(
  ctx: ApplyCtx,
  payload: Record<string, string>,
): ApplyOutcome | null {
  const alias = (payload.child_alias ?? "").trim();
  const childId = ctx.childIdByAlias.get(alias);
  if (!childId) return null;
  const antigen = (payload.antigen ?? "").trim();
  const dueDate = payload.due_date?.trim() || null;
  const key = `${childId}|${antigen}|${dueDate ?? ""}`;
  const existing = ctx.immByKey.get(key);
  if (existing) {
    const incomingDateGiven =
      payload.date_given?.trim() || existing.date_given || null;
    const incomingPlace = payload.place?.trim() || existing.place || null;
    const changed: string[] = [];
    if (existing.dose_status !== payload.dose_status)
      changed.push("dose_status");
    if ((existing.date_given ?? null) !== incomingDateGiven)
      changed.push("date_given");
    if ((existing.place ?? null) !== incomingPlace) changed.push("place");
    if (changed.length === 0) {
      return {
        code: "UNCHANGED",
        message: "Imunisasi sudah tercatat sama — tidak diubah.",
      };
    }
    if (existing.source === "MANUAL") {
      // UJI-02: jalur perbaikan/unblock tidak menimpa catatan manual bidan.
      return {
        code: "CONFLICT_MANUAL",
        message: `Catatan bidan (${existing.dose_status}) berbeda dari file (${payload.dose_status}) — catatan bidan dipertahankan, tidak ditimpa.`,
      };
    }
    updateImmunizationImportFields(existing.id, {
      dose_status: payload.dose_status,
      date_given: incomingDateGiven,
      place: incomingPlace,
    });
    return {
      code: "UPDATED",
      message: `Imunisasi diperbarui: ${changed.join(", ")}.`,
    };
  }
  const record: ImmunizationRecord = {
    id: uuid(),
    posyandu_id: ctx.posyanduId,
    child_id: childId,
    import_run_id: ctx.importRunId,
    antigen,
    dose_status: payload.dose_status,
    date_given: payload.date_given?.trim() || null,
    due_date: dueDate,
    place: payload.place?.trim() || null,
    created_at: ctx.now,
  };
  insertImmunization(record);
  ctx.immByKey.set(key, record);
  return { code: null, message: null };
}

/** Terapkan semua baris ACCEPTED satu impor (dipakai saat impor terblokir lolos ambang sesudah perbaikan). */
export function applyAllAcceptedRows(
  ctx: ApplyCtx,
  rows: ImportRowVerdict[],
): Map<string, ApplyOutcome> {
  const codes = new Map<string, ApplyOutcome>();
  const byKind = (file: string) =>
    rows.filter((r) => r.source_file === file && r.verdict === "ACCEPTED");
  for (const row of byKind("children.csv")) {
    codes.set(row.id, applyChildPayload(ctx, parseRowPayload(row.payload)));
  }
  for (const row of byKind("measurements.csv")) {
    const res = applyMeasurementPayload(ctx, parseRowPayload(row.payload));
    if (res) codes.set(row.id, res);
  }
  for (const row of byKind("immunizations.csv")) {
    const res = applyImmunizationPayload(ctx, parseRowPayload(row.payload));
    if (res) codes.set(row.id, res);
  }
  return codes;
}
