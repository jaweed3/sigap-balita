import Papa from "papaparse";
import { isValidPeriodLabel } from "@server/modules/imports/domain/importValidation";
import {
  parseLooseDate,
  parseLoosePeriod,
} from "@server/modules/imports/domain/importNormalize/dates";
import type { ImportCsvKind } from "@server/modules/imports/domain/importNormalize/headers";
import {
  aliasLookup,
  normalizeHeaderName,
} from "@server/modules/imports/domain/importNormalize/headers";
import { parseLooseNumber } from "@server/modules/imports/domain/importNormalize/numbers";
import {
  looseDoseStatus,
  looseHasKia,
  looseMarker,
  looseSex,
} from "@server/modules/imports/domain/importNormalize/values";

/** Batas impor per file (UNIDA-510): skala posyandu, bukan data warehouse. */
export const IMPORT_MAX_ROWS = 20_000;
export const IMPORT_MAX_COLUMNS = 500;
export const IMPORT_MAX_CELL_CHARS = 5_000;

/** Cek murah sebelum parse/DB: jumlah baris dari hitungan newline. */
export function assertCsvRowLimit(text: string): void {
  const lineCount = (text.match(/\n/g) ?? []).length + 1;
  if (lineCount > IMPORT_MAX_ROWS + 1) {
    throw new Error(
      `File impor terlalu banyak baris (maksimal ${IMPORT_MAX_ROWS.toLocaleString("id-ID")} baris per file). Bagi file per periode.`,
    );
  }
}

function assertCsvWithinLimits(
  text: string,
  parsed: { data: Record<string, string>[]; meta: { fields?: string[] } },
): void {
  const lineCount = (text.match(/\n/g) ?? []).length + 1;
  if (lineCount > IMPORT_MAX_ROWS + 1 || parsed.data.length > IMPORT_MAX_ROWS) {
    throw new Error(
      `File impor terlalu banyak baris (maksimal ${IMPORT_MAX_ROWS.toLocaleString("id-ID")} baris per file). Bagi file per periode.`,
    );
  }
  const columns = parsed.meta.fields?.length ?? 0;
  if (columns > IMPORT_MAX_COLUMNS) {
    throw new Error(
      `File impor terlalu banyak kolom (maksimal ${IMPORT_MAX_COLUMNS} kolom). Periksa file ekspornya.`,
    );
  }
  for (const row of parsed.data) {
    for (const value of Object.values(row)) {
      if (typeof value === "string" && value.length > IMPORT_MAX_CELL_CHARS) {
        throw new Error(
          `Ada sel impor yang terlalu panjang (maksimal ${IMPORT_MAX_CELL_CHARS.toLocaleString("id-ID")} karakter per sel).`,
        );
      }
    }
  }
}

/** Pilih delimiter dari baris pertama non-kosong (koma/semikolon/tab/pipa). */
export function sniffDelimiter(text: string): string {
  const firstLine =
    text
      .replace(/^\uFEFF/, "")
      .split(/\r?\n/)
      .find((l) => l.trim() !== "") ?? "";
  let best = ",";
  let bestCount = -1;
  for (const d of [",", ";", "\t", "|"]) {
    const count = firstLine.split(d).length - 1;
    if (count > bestCount) {
      best = d;
      bestCount = count;
    }
  }
  return best;
}

/** Normalisasi nilai satu baris sesuai jenis file. Field asing dibiarkan. */
export function normalizeImportRow(
  kind: ImportCsvKind,
  row: Record<string, string>,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(row)) {
    out[k] = typeof v === "string" ? v.trim() : String(v ?? "");
  }
  if (kind === "children") {
    if (out.date_of_birth)
      out.date_of_birth = parseLooseDate(out.date_of_birth);
    if (out.sex) out.sex = looseSex(out.sex);
    if (out.birth_weight_kg)
      out.birth_weight_kg = parseLooseNumber(out.birth_weight_kg);
    if (out.has_kia_book !== undefined)
      out.has_kia_book = looseHasKia(out.has_kia_book);
  } else if (kind === "measurements") {
    if (out.measured_date)
      out.measured_date = parseLooseDate(out.measured_date);
    if (out.period) out.period = parseLoosePeriod(out.period);
    if (out.weight_kg) out.weight_kg = parseLooseNumber(out.weight_kg);
    if (out.height_cm) out.height_cm = parseLooseNumber(out.height_cm);
    if (out.status_marker_from_source)
      out.status_marker_from_source = looseMarker(
        out.status_marker_from_source,
      );
    // Ekspor banyak sistem hanya punya periode: tanggal ukur = pertengahan
    // bulan, sama seperti konvensi register lebar.
    if (!out.measured_date && isValidPeriodLabel(out.period ?? "")) {
      out.measured_date = `${out.period}-15`;
    }
  } else {
    if (out.date_given) out.date_given = parseLooseDate(out.date_given);
    if (out.due_date) out.due_date = parseLooseDate(out.due_date);
    if (out.dose_status) out.dose_status = looseDoseStatus(out.dose_status);
  }
  return out;
}

function mapRowHeaders(
  row: Record<string, string>,
  lookup: Map<string, string>,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(row)) {
    const normalized = normalizeHeaderName(key);
    const canonical = lookup.get(normalized) ?? normalized;
    if (out[canonical] === undefined || out[canonical] === "") {
      out[canonical] = value ?? "";
    }
  }
  return out;
}

/**
 * Parse CSV impor toleran → baris kanonis ternormalisasi untuk satu jenis
 * file. Header tak dikenal tetap dibawa dengan nama ternormalisasi (validator
 * mengabaikannya); header kanonis yang bentrok memakai nilai pertama.
 */
export function parseImportCsv(
  text: string,
  kind: ImportCsvKind,
): Record<string, string>[] {
  const clean = text.replace(/^\uFEFF/, "");
  const parsed = Papa.parse<Record<string, string>>(clean, {
    header: true,
    skipEmptyLines: true,
    delimiter: sniffDelimiter(clean),
  });
  assertCsvWithinLimits(clean, parsed);
  const lookup = aliasLookup(kind);
  return parsed.data.map((row) =>
    normalizeImportRow(kind, mapRowHeaders(row, lookup)),
  );
}

/** Petakan kunci payload satu baris (sinonim apa pun) ke kunci kanonis per jenis file. */
export function mapImportRowHeaders(
  kind: ImportCsvKind,
  row: Record<string, string>,
): Record<string, string> {
  return mapRowHeaders(row, aliasLookup(kind));
}

/** Petakan header register lebar (bb_/tb_/ket_ + sinonim) ke kanonis, hasilnya CSV berkoma. */
export function mapRegisterCsvText(text: string): string {
  const clean = text.replace(/^\uFEFF/, "");
  const parsed = Papa.parse<Record<string, string>>(clean, {
    header: true,
    skipEmptyLines: true,
    delimiter: sniffDelimiter(clean),
  });
  assertCsvWithinLimits(clean, parsed);
  const lookup = aliasLookup("children");
  const canonicalHeader = (raw: string): string => {
    const n = normalizeHeaderName(raw);
    const bb = /^(bb|berat|berat_badan)_(\d{4})_(\d{2})$/.exec(n);
    if (bb) return `bb_${bb[2]}_${bb[3]}`;
    const tb = /^(tb|tinggi|panjang_badan|pb)_(\d{4})_(\d{2})$/.exec(n);
    if (tb) return `tb_${tb[2]}_${tb[3]}`;
    const ket = /^(ket|keterangan|status_gizi|gizi)_(\d{4})_(\d{2})$/.exec(n);
    if (ket) return `ket_${ket[2]}_${ket[3]}`;
    return lookup.get(n) ?? n;
  };
  const columns: string[] = [];
  const rows = parsed.data.map((row) => {
    const mapped: Record<string, string> = {};
    for (const [key, value] of Object.entries(row)) {
      const canonical = canonicalHeader(key);
      if (!columns.includes(canonical)) columns.push(canonical);
      if (mapped[canonical] === undefined || mapped[canonical] === "") {
        mapped[canonical] = value ?? "";
      }
    }
    return mapped;
  });
  return Papa.unparse(rows, { columns });
}
