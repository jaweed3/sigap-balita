import { inflateRawSync } from "node:zlib";

/** Helper ZIP/XML tingkat rendah untuk spreadsheetZip: unzip berguard anti zip-bomb + parse sheet XML menjadi baris. */
const ZIP_LOCAL = 0x04034b50;
const ZIP_CENTRAL = 0x02014b50;
const ZIP_EOCD = 0x06054b50;

interface ZipEntry {
  name: string;
  method: number;
  compressedSize: number;
  localOffset: number;
}

/**
 * Batas keras melawan zip-bomb dari file tidak tepercaya: jumlah entri,
 * ukuran hasil dekompresi per entri & total, baris, dan kolom (batas
 * Excel sendiri 16.384 kolom). Pelanggaran dilempar sebagai Error
 * berbahasa pengguna — pemanggil impor mengubahnya jadi 400.
 */
const MAX_ZIP_ENTRIES = 64;
const MAX_ENTRY_DECOMPRESSED_BYTES = 25 * 1024 * 1024;
const MAX_TOTAL_DECOMPRESSED_BYTES = 50 * 1024 * 1024;
const MAX_SHEET_ROWS = 100_000;
const MAX_SHEET_COLUMNS = 16_384;

function tooLargeError(what: string): Error {
  return new Error(
    `File Excel terlalu besar (${what}). Kecilkan file atau ekspor sebagai CSV.`,
  );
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
    if (entries.length > MAX_ZIP_ENTRIES) {
      throw tooLargeError("terlalu banyak bagian file");
    }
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
    if (entries.length > MAX_ZIP_ENTRIES) {
      throw tooLargeError("terlalu banyak bagian file");
    }
    if (Number.isNaN(compressedSize)) break; // data descriptor: ukuran tak diketahui
    offset += 30 + nameLen + extraLen + compressedSize;
  }
  return entries;
}

export function unzipEntries(buf: Buffer): Map<string, Buffer> {
  const entries = readCentralDirectory(buf) ?? readLocalEntries(buf);
  const out = new Map<string, Buffer>();
  let totalDecompressed = 0;
  for (const e of entries) {
    const nameLen = buf.readUInt16LE(e.localOffset + 26);
    const extraLen = buf.readUInt16LE(e.localOffset + 28);
    const start = e.localOffset + 30 + nameLen + extraLen;
    const data = buf.subarray(start, start + e.compressedSize);
    let decoded: Buffer;
    if (e.method === 0) {
      if (data.length > MAX_ENTRY_DECOMPRESSED_BYTES) {
        throw tooLargeError(`bagian ${e.name} terlalu besar`);
      }
      decoded = Buffer.from(data);
    } else if (e.method === 8) {
      try {
        decoded = inflateRawSync(data, {
          maxOutputLength: MAX_ENTRY_DECOMPRESSED_BYTES,
        });
      } catch {
        throw tooLargeError(`bagian ${e.name} terlalu besar atau rusak`);
      }
    } else {
      continue;
    }
    totalDecompressed += decoded.length;
    if (totalDecompressed > MAX_TOTAL_DECOMPRESSED_BYTES) {
      throw tooLargeError("isi file terlalu besar setelah dibuka");
    }
    out.set(e.name, decoded);
  }
  return out;
}

function decodeXmlEntities(text: string): string {
  return text.replace(
    /&(#x[0-9a-fA-F]+|#\d+|lt|gt|quot|apos|amp);/g,
    (_whole, entity: string) => {
      if (entity.startsWith("#")) {
        const cp = entity.startsWith("#x")
          ? Number.parseInt(entity.slice(2), 16)
          : Number.parseInt(entity.slice(1), 10);
        // Di luar rentang Unicode (mis. &#x110000;) jangan melempar RangeError.
        if (!Number.isFinite(cp) || cp < 0 || cp > 0x10ffff) return "�";
        try {
          return String.fromCodePoint(cp);
        } catch {
          return "�";
        }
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

export function sharedStrings(xml: string): string[] {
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

export function sheetRows(xml: string, shared: string[]): string[][] {
  const rows: string[][] = [];
  for (const rowMatch of xml.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
    if (rows.length >= MAX_SHEET_ROWS) {
      throw tooLargeError("terlalu banyak baris");
    }
    const cells: string[] = [];
    let width = 0;
    for (const cell of rowMatch[1].matchAll(
      /<c\s+([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g,
    )) {
      const attrs = cell[1];
      const inner = cell[2] ?? "";
      const ref = /r="([A-Z]+\d+)"/.exec(attrs)?.[1] ?? "";
      const col = ref ? columnIndex(ref) : cells.length;
      if (col >= MAX_SHEET_COLUMNS) {
        throw tooLargeError("terlalu banyak kolom");
      }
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
