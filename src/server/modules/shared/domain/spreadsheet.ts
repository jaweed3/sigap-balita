import Papa from "papaparse";
import {
  sharedStrings,
  sheetRows,
  unzipEntries,
} from "@server/modules/shared/domain/spreadsheetZip";

/**
 * Pembaca spreadsheet minimal untuk impor bidan: file .xlsx (ZIP berisi XML)
 * diubah menjadi teks CSV agar seluruh pipeline impor lama (register lebar
 * Format 2 maupun 3 file tidy) tidak perlu berubah. Format .xls lama (OLE)
 * ditolak dengan pesan yang bisa ditindaklanjuti pengguna.
 *
 * Sengaja tanpa dependensi eksternal: register posyandu adalah lembar datar
 * satu sheet — cukup shared strings, inline strings, dan sel numerik.
 */

/** Baris sheet pertama file .xlsx sebagai matriks string (baris 1 = header). */
export function xlsxToRows(data: Uint8Array): string[][] {
  const buf = Buffer.from(data);
  const files = unzipEntries(buf);
  const sharedXml = files.get("xl/sharedStrings.xml")?.toString("utf8") ?? "";
  const shared = sharedXml ? sharedStrings(sharedXml) : [];

  // Sheet pertama dari workbook.xml + rels; fallback: worksheet pertama.
  let sheetPath: string | null = null;
  const workbook = files.get("xl/workbook.xml")?.toString("utf8") ?? "";
  const rels = files.get("xl/_rels/workbook.xml.rels")?.toString("utf8") ?? "";
  const firstSheetId = /<sheet[^>]*r:id="([^"]+)"/.exec(workbook)?.[1] ?? null;
  if (firstSheetId) {
    const target = new RegExp(
      `<Relationship[^>]*Id="${firstSheetId}"[^>]*Target="([^"]+)"`,
    ).exec(rels)?.[1];
    if (target) {
      sheetPath = target.startsWith("/") ? target.slice(1) : `xl/${target}`;
    }
  }
  if (!sheetPath) {
    sheetPath =
      [...files.keys()].find(
        (k) => k.startsWith("xl/worksheets/") && k.endsWith(".xml"),
      ) ?? null;
  }
  const sheetXml = sheetPath ? files.get(sheetPath)?.toString("utf8") : null;
  if (!sheetXml) {
    throw new Error(
      "File Excel ini tidak ditemukan lembar datanya. Simpan ulang sebagai .xlsx dari Excel/Sheets, atau ekspor sebagai CSV.",
    );
  }
  return sheetRows(sheetXml, shared);
}

/** True bila buffer berawal dengan signature ZIP (kemungkinan besar .xlsx). */
export function isZipBuffer(data: Uint8Array): boolean {
  return (
    data.length >= 4 &&
    data[0] === 0x50 &&
    data[1] === 0x4b &&
    data[2] === 0x03 &&
    data[3] === 0x04
  );
}

/** True bila buffer adalah OLE lama (.xls) yang tidak kami parse. */
export function isOleBuffer(data: Uint8Array): boolean {
  return (
    data.length >= 4 &&
    data[0] === 0xd0 &&
    data[1] === 0xcf &&
    data[2] === 0x11 &&
    data[3] === 0xe0
  );
}

/**
 * Masukan unggahan bidan (teks CSV atau buffer .xlsx) → teks CSV kanonis
 * berkoma. Error berbahasa Indonesia untuk format yang tidak didukung.
 */
export function spreadsheetInputToCsvText(
  input: string | ArrayBuffer | Uint8Array,
): string {
  if (typeof input === "string") return input.replace(/^\uFEFF/, "");
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (isZipBuffer(bytes)) {
    return Papa.unparse(xlsxToRows(bytes));
  }
  if (isOleBuffer(bytes)) {
    throw new Error(
      "File .xls (format lama Excel) tidak didukung. Simpan ulang sebagai .xlsx atau .csv dari Excel/Sheets.",
    );
  }
  return new TextDecoder("utf-8").decode(bytes).replace(/^\uFEFF/, "");
}
