import { inflateRawSync } from "node:zlib";
import Papa from "papaparse";

/**
 * Pembaca spreadsheet minimal untuk impor bidan: file .xlsx (ZIP berisi XML)
 * diubah menjadi teks CSV agar seluruh pipeline impor lama (register lebar
 * Format 2 maupun 3 file tidy) tidak perlu berubah. Format .xls lama (OLE)
 * ditolak dengan pesan yang bisa ditindaklanjuti pengguna.
 *
 * Sengaja tanpa dependensi eksternal: register posyandu adalah lembar datar
 * satu sheet — cukup shared strings, inline strings, dan sel numerik.
 */

const ZIP_LOCAL = 0x04034b50;
const ZIP_CENTRAL = 0x02014b50;
const ZIP_EOCD = 0x06054b50;

interface ZipEntry {
  name: string;
  method: number;
  compressedSize: number;
  localOffset: number;
}

function readCentralDirectory(buf: Buffer): ZipEntry[] | null {
  const scanStart = Math.max(0, buf.length - 65_557);
  let eocd = -1;
  for (let i = buf.length - 22; i >= scanStart; i--) {
    if (buf.readUInt32LE(i) === ZIP_EOCD) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return null;
  const count = buf.readUInt16LE(eocd + 10);
  let offset = buf.readUInt32LE(eocd + 16);
  const entries: ZipEntry[] = [];
  for (let n = 0; n < count; n++) {
    if (offset + 46 > buf.length || buf.readUInt32LE(offset) !== ZIP_CENTRAL) {
      break;
    }
    const method = buf.readUInt16LE(offset + 10);
    const compressedSize = buf.readUInt32LE(offset + 20);
    const nameLen = buf.readUInt16LE(offset + 28);
    const extraLen = buf.readUInt16LE(offset + 30);
    const commentLen = buf.readUInt16LE(offset + 32);
    const localOffset = buf.readUInt32LE(offset + 42);
    const name = buf
      .subarray(offset + 46, offset + 46 + nameLen)
      .toString("utf8");
    entries.push({ name, method, compressedSize, localOffset });
    offset += 46 + nameLen + extraLen + commentLen;
  }
  return entries.length > 0 ? entries : null;
}

function readLocalEntries(buf: Buffer): ZipEntry[] {
  const entries: ZipEntry[] = [];
  let offset = 0;
  while (offset + 30 <= buf.length) {
    if (buf.readUInt32LE(offset) !== ZIP_LOCAL) break;
    const flags = buf.readUInt16LE(offset + 6);
    const method = buf.readUInt16LE(offset + 8);
    const compressedSize =
      flags & 0x08 ? Number.NaN : buf.readUInt32LE(offset + 18);
    const nameLen = buf.readUInt16LE(offset + 26);
    const extraLen = buf.readUInt16LE(offset + 28);
    const name = buf
      .subarray(offset + 30, offset + 30 + nameLen)
      .toString("utf8");
    entries.push({ name, method, compressedSize, localOffset: offset });
    if (Number.isNaN(compressedSize)) break; // data descriptor: ukuran tak diketahui
    offset += 30 + nameLen + extraLen + compressedSize;
  }
  return entries;
}

function unzipEntries(buf: Buffer): Map<string, Buffer> {
  const entries = readCentralDirectory(buf) ?? readLocalEntries(buf);
  const out = new Map<string, Buffer>();
  for (const e of entries) {
    const nameLen = buf.readUInt16LE(e.localOffset + 26);
    const extraLen = buf.readUInt16LE(e.localOffset + 28);
    const start = e.localOffset + 30 + nameLen + extraLen;
    const data = buf.subarray(start, start + e.compressedSize);
    if (e.method === 0) {
      out.set(e.name, Buffer.from(data));
    } else if (e.method === 8) {
      out.set(e.name, inflateRawSync(data));
    }
  }
  return out;
}

function decodeXmlEntities(text: string): string {
  return text.replace(
    /&(#x[0-9a-fA-F]+|#\d+|lt|gt|quot|apos|amp);/g,
    (_whole, entity: string) => {
      if (entity.startsWith("#x")) {
        return String.fromCodePoint(Number.parseInt(entity.slice(2), 16));
      }
      if (entity.startsWith("#")) {
        return String.fromCodePoint(Number.parseInt(entity.slice(1), 10));
      }
      switch (entity) {
        case "lt":
          return "<";
        case "gt":
          return ">";
        case "quot":
          return '"';
        case "apos":
          return "'";
        default:
          return "&";
      }
    },
  );
}

function sharedStrings(xml: string): string[] {
  const out: string[] = [];
  for (const si of xml.matchAll(/<si>([\s\S]*?)<\/si>/g)) {
    const parts = [...si[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((m) =>
      decodeXmlEntities(m[1]),
    );
    out.push(parts.join(""));
  }
  return out;
}

function columnIndex(cellRef: string): number {
  const letters = /^[A-Z]+/.exec(cellRef)?.[0] ?? "";
  let idx = 0;
  for (const ch of letters) idx = idx * 26 + (ch.charCodeAt(0) - 64);
  return idx - 1;
}

function sheetRows(xml: string, shared: string[]): string[][] {
  const rows: string[][] = [];
  for (const rowMatch of xml.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
    const cells: string[] = [];
    let width = 0;
    for (const cell of rowMatch[1].matchAll(
      /<c\s+([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g,
    )) {
      const attrs = cell[1];
      const inner = cell[2] ?? "";
      const ref = /r="([A-Z]+\d+)"/.exec(attrs)?.[1] ?? "";
      const col = ref ? columnIndex(ref) : cells.length;
      const type = /t="([^"]+)"/.exec(attrs)?.[1] ?? "n";
      let value = "";
      if (type === "inlineStr") {
        value = [...inner.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)]
          .map((m) => decodeXmlEntities(m[1]))
          .join("");
      } else {
        const v = /<v>([\s\S]*?)<\/v>/.exec(inner)?.[1] ?? "";
        if (type === "s") {
          value = shared[Number.parseInt(v.trim(), 10)] ?? "";
        } else if (type === "b") {
          value = v.trim() === "1" ? "TRUE" : "FALSE";
        } else {
          value = decodeXmlEntities(v).trim();
        }
      }
      cells[col] = value;
      width = Math.max(width, col + 1);
    }
    const row: string[] = [];
    for (let i = 0; i < width; i++) row.push(cells[i] ?? "");
    rows.push(row);
  }
  // Buang baris kosong di ekor (sheet Excel sering menyertakannya).
  while (rows.length > 0 && rows[rows.length - 1].every((c) => c === "")) {
    rows.pop();
  }
  return rows;
}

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
