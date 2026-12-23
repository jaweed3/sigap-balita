/**
 * Lapisan normalisasi impor: mengubah CSV/XLSX apa adanya dari sumber
 * (delimiter titik-koma Excel id-ID, header Bahasa Indonesia, tanggal
 * DD/MM/YYYY, desimal koma) menjadi baris kanonis yang validator ketat
 * (`importValidation`) bisa periksa. Nilai yang tetap tidak masuk akal
 * dibiarkan apa adanya supaya validator menolaknya dengan alasan jelas —
 * normalisasi tidak pernah menebak data.
 */
export type { ImportCsvKind } from "./importNormalize/headers";
export { normalizeHeaderName } from "./importNormalize/headers";
export {
  excelSerialToIso,
  isUsableImportDate,
  parseLooseDate,
  parseLoosePeriod,
} from "./importNormalize/dates";
export { parseLooseNumber } from "./importNormalize/numbers";
export {
  assertCsvRowLimit,
  mapImportRowHeaders,
  mapRegisterCsvText,
  normalizeImportRow,
  parseImportCsv,
  sniffDelimiter,
} from "./importNormalize/rows";
