import { audit } from "@server/modules/shared/repository/audit";
import { nowIso, uuid } from "@server/infrastructure/db";
import { evaluateImportThreshold } from "@server/modules/imports/domain/importValidation";
import {
  mapImportRowHeaders,
  normalizeImportRow,
} from "@server/modules/imports/domain/importNormalize";
import {
  clearImportRowErrors,
  getImportRowById,
  getImportRun,
  insertImportRowError,
  listAllImportRows,
  setImportInserted,
  updateImportRowVerdict,
  updateImportRunResult,
  type ImportRowVerdict,
  type ImportVerdict,
} from "@server/modules/imports/repository/imports";
import type { UserRow } from "@server/modules/users/repository/users";
import { DomainError } from "@server/modules/shared/service/workflowService";
import {
  applyAllAcceptedRows,
  applyChildPayload,
  applyImmunizationPayload,
  applyMeasurementPayload,
  buildApplyCtx,
  FILE_KIND,
  parseRowPayload,
} from "@server/modules/imports/service/importApi/applyRows";
import { getImportDetail } from "@server/modules/imports/service/importApi/detail";
import { validateFixedRow } from "@server/modules/imports/service/importApi/fixValidation";
import {
  recountImportRun,
  statusForCounts,
} from "@server/modules/imports/service/importApi/recount";
import {
  CONFIRMED_STATUSES,
  type ImportRunDetail,
} from "@server/modules/imports/service/importApi/types";

// ── Perbaikan baris ditolak dari halaman Validasi Impor ────────────────────
// Bidan memperbaiki payload baris yang REJECTED langsung di tabel; server
// menormalisasi ulang, memvalidasi dengan validator yang sama seperti impor
// awal, lalu menerapkan hasilnya: diterima → masuk data (atau ditunda sampai
// threshold lolos pada impor yang semula terblokir), duplikat → DUPLICATE,
// tetap buruk → REJECTED dengan alasan baru. Impor yang sudah dikonfirmasi
// tidak bisa diubah; koreksi sesudah itu lewat impor ulang (upsert).

function persistFixedRow(
  row: ImportRowVerdict,
  payload: Record<string, string>,
  verdict: ImportVerdict,
  code: string | null,
  message: string | null,
  now: string,
): void {
  updateImportRowVerdict({
    id: row.id,
    payload,
    verdict,
    error_code: code,
    error_message: message,
  });
  clearImportRowErrors(row.import_run_id, row.source_file, row.row_number);
  if (verdict === "REJECTED") {
    insertImportRowError({
      id: uuid(),
      import_run_id: row.import_run_id,
      source_file: row.source_file,
      row_number: row.row_number,
      raw_payload: payload,
      error_code: code ?? "REJECTED",
      error_message: message ?? "Baris tidak valid.",
      created_at: now,
    });
  }
}

/**
 * Perbaiki satu baris REJECTED dari halaman Validasi Impor. Payload yang
 * dikirim bidan dinormalisasi dengan lapisan toleran yang sama seperti
 * unggahan awal, lalu divalidasi ulang deterministik.
 */
export function fixImportRow(
  actor: UserRow,
  importRunId: string,
  rowId: string,
  payloadInput: Record<string, string>,
): ImportRunDetail {
  const run = getImportRun(importRunId, actor.posyandu_id);
  if (!run) throw new DomainError(404, "Impor tidak ditemukan");
  if (CONFIRMED_STATUSES.includes(run.status)) {
    throw new DomainError(
      409,
      "Impor ini sudah dikonfirmasi — baris tidak bisa diperbaiki lagi. Koreksi lewat impor ulang periode berikutnya.",
    );
  }
  const row = getImportRowById(rowId);
  if (!row || row.import_run_id !== run.id) {
    throw new DomainError(404, "Baris impor tidak ditemukan");
  }
  if (row.verdict === "DUPLICATE") {
    throw new DomainError(
      409,
      "Baris duplikat tidak perlu diperbaiki — datanya sudah masuk lewat baris lain di file ini.",
    );
  }
  if (row.verdict === "ACCEPTED") {
    throw new DomainError(
      409,
      "Baris ini sudah diterima. Untuk mengoreksinya, unggah ulang file pada periode berikutnya (baris berubah akan diperbarui).",
    );
  }

  const kind = FILE_KIND[row.source_file];
  if (!kind) throw new DomainError(400, "File baris tidak dikenal");
  const now = nowIso();
  const todayIso = now.slice(0, 10);
  const normalized = normalizeImportRow(
    kind,
    mapImportRowHeaders(kind, payloadInput),
  );
  const ctx = buildApplyCtx(actor.posyandu_id, run.id, now);
  const allRows = listAllImportRows(run.id);

  const initial = validateFixedRow({
    kind,
    normalized,
    todayIso,
    ctx,
    allRows,
  });
  const verdict: ImportVerdict = initial.verdict;
  let code: string | null = initial.code;
  let message: string | null = initial.message;

  const runInserted = (run.inserted ?? 0) === 1;

  if (verdict === "ACCEPTED" && runInserted) {
    // Impor ini sudah masuk data sebagian (tidak terblokir saat unggah):
    // terapkan baris yang diperbaiki sekarang juga.
    const outcome =
      kind === "children"
        ? applyChildPayload(ctx, normalized)
        : kind === "measurements"
          ? applyMeasurementPayload(ctx, normalized)
          : applyImmunizationPayload(ctx, normalized);
    code = outcome?.code ?? null;
    message = outcome?.message ?? null;
    persistFixedRow(row, normalized, verdict, code, message, now);
  } else {
    persistFixedRow(row, normalized, verdict, code, message, now);
    if (verdict === "ACCEPTED" && !runInserted) {
      // Impor semula terblokir: bila perbaikan ini membuat ambang lolos,
      // masukkan seluruh baris diterima sekaligus.
      const recount = recountImportRun(run.id);
      if (!evaluateImportThreshold(recount.meta).blocked) {
        const codes = applyAllAcceptedRows(ctx, listAllImportRows(run.id));
        for (const [editedRowId, outcome] of codes) {
          const stored = getImportRowById(editedRowId);
          if (
            stored &&
            (stored.error_code !== outcome.code ||
              stored.error_message !== outcome.message)
          ) {
            updateImportRowVerdict({
              id: editedRowId,
              payload: parseRowPayload(stored.payload),
              verdict: stored.verdict,
              error_code: outcome.code,
              error_message: outcome.message,
            });
          }
        }
        setImportInserted(run.id, true, now);
      }
    }
  }

  const final = recountImportRun(run.id);
  updateImportRunResult(
    run.id,
    statusForCounts(final.meta),
    final.accepted,
    final.rejected,
    now,
    final.meta,
  );
  audit({
    posyandu_id: actor.posyandu_id,
    actor_type: "MIDWIFE",
    actor_id: actor.id,
    entity_type: "import_run",
    entity_id: run.id,
    action: "IMPORT_ROW_FIXED",
    payload: {
      row_id: row.id,
      source_file: row.source_file,
      row_number: row.row_number,
      verdict,
      error_code: code,
    },
  });
  return getImportDetail(actor, run.id);
}
