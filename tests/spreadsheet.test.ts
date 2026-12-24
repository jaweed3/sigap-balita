import { describe, expect, test } from "bun:test";
import { deflateRawSync } from "node:zlib";
import {
  isOleBuffer,
  spreadsheetInputToCsvText,
  xlsxToRows,
} from "@server/modules/shared/domain/spreadsheet";
import {
  excelSerialToIso,
  mapRegisterCsvText,
  parseImportCsv,
  parseLooseNumber,
  sniffDelimiter,
} from "@server/modules/imports/domain/importNormalize";

/** Writer ZIP stored-entries minimal untuk fixture .xlsx in-memory. */
function zipStored(files: Record<string, string>): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const data = Buffer.from(content, "utf8");
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 8); // method stored
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(Buffer.byteLength(name), 26);
    const localPart = Buffer.concat([local, Buffer.from(name, "utf8"), data]);
    locals.push(localPart);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(0, 10);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(Buffer.byteLength(name), 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(Buffer.concat([central, Buffer.from(name, "utf8")]));
    offset += localPart.length;
  }
  const cdOffset = offset;
  const cdSize = centrals.reduce((n, b) => n + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(Object.keys(files).length, 8);
  eocd.writeUInt16LE(Object.keys(files).length, 10);
  eocd.writeUInt32LE(cdSize, 12);
  eocd.writeUInt32LE(cdOffset, 16);
  return Buffer.concat([...locals, ...centrals, eocd]);
}

/** Writer ZIP deflate-entries minimal (untuk fixture zip-bomb). */
function zipDeflated(files: Record<string, Buffer>): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const compressed = deflateRawSync(content);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(8, 8); // method deflate
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(content.length, 22);
    local.writeUInt16LE(Buffer.byteLength(name), 26);
    const localPart = Buffer.concat([
      local,
      Buffer.from(name, "utf8"),
      compressed,
    ]);
    locals.push(localPart);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(content.length, 24);
    central.writeUInt16LE(Buffer.byteLength(name), 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(Buffer.concat([central, Buffer.from(name, "utf8")]));
    offset += localPart.length;
  }
  const cdOffset = offset;
  const cdSize = centrals.reduce((n, b) => n + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(Object.keys(files).length, 8);
  eocd.writeUInt16LE(Object.keys(files).length, 10);
  eocd.writeUInt32LE(cdSize, 12);
  eocd.writeUInt32LE(cdOffset, 16);
  return Buffer.concat([...locals, ...centrals, eocd]);
}

function minimalXlsx(): Buffer {
  const shared = [
    "child_alias",
    "child_name",
    "date_of_birth",
    "sex",
    "bb_2026_10",
    "bb_2026_11",
    "BAL-9901",
    "Bima Xlsx",
    "2024-03-10",
    "L",
  ];
  const sharedXml = `<?xml version="1.0"?><sst>${shared.map((s) => `<si><t>${s}</t></si>`).join("")}</sst>`;
  const sheet =
    `<?xml version="1.0"?><worksheet><sheetData>` +
    `<row r="1">${shared
      .slice(0, 6)
      .map((_, i) => `<c r="${"ABCDEF"[i]}1" t="s"><v>${i}</v></c>`)
      .join("")}</row>` +
    `<row r="2"><c r="A2" t="s"><v>6</v></c><c r="B2" t="s"><v>7</v></c>` +
    `<c r="C2" t="s"><v>8</v></c><c r="D2" t="s"><v>9</v></c>` +
    `<c r="E2"><v>9.1</v></c><c r="F2"><v>9.25</v></c></row>` +
    `</sheetData></worksheet>`;
  return zipStored({
    "[Content_Types].xml": `<?xml version="1.0"?><Types/>`,
    "xl/workbook.xml": `<?xml version="1.0"?><workbook><sheets><sheet name="Register" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `<?xml version="1.0"?><Relationships><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
    "xl/sharedStrings.xml": sharedXml,
    "xl/worksheets/sheet1.xml": sheet,
  });
}

describe("xlsx reader", () => {
  test("membaca shared strings + sel numerik dari sheet pertama", () => {
    const rows = xlsxToRows(minimalXlsx());
    expect(rows[0]).toEqual([
      "child_alias",
      "child_name",
      "date_of_birth",
      "sex",
      "bb_2026_10",
      "bb_2026_11",
    ]);
    expect(rows[1]).toEqual([
      "BAL-9901",
      "Bima Xlsx",
      "2024-03-10",
      "L",
      "9.1",
      "9.25",
    ]);
  });

  test("buffer xlsx menjadi teks CSV; teks biasa hanya dibuang BOM-nya", () => {
    const csv = spreadsheetInputToCsvText(minimalXlsx());
    expect(csv).toContain("BAL-9901");
    expect(csv).toContain("9.25");
    expect(spreadsheetInputToCsvText("\uFEFFa,b\n1,2")).toBe("a,b\n1,2");
  });

  test("zip-bomb: entri hasil dekompresi raksasa ditolak sebagai error pengguna", () => {
    const bomb = zipDeflated({
      "xl/worksheets/sheet1.xml": Buffer.alloc(30 * 1024 * 1024),
    });
    expect(bomb.length).toBeLessThan(1024 * 1024);
    expect(() => xlsxToRows(bomb)).toThrow(/terlalu besar/);
  });

  test("zip dengan entri berlebih ditolak", () => {
    const files: Record<string, string> = {
      "xl/worksheets/sheet1.xml": "<worksheet/>",
    };
    for (let i = 0; i < 64; i++) files[`xl/part${i}.xml`] = "<x/>";
    expect(() => xlsxToRows(zipStored(files))).toThrow(/terlalu banyak bagian/);
  });

  test("entitas XML di luar rentang Unicode tidak melempar RangeError", () => {
    const buf = zipStored({
      "xl/sharedStrings.xml":
        "<sst><si><t>&#x110000;</t></si><si><t>&#65;</t></si></sst>",
      "xl/worksheets/sheet1.xml": `<worksheet><sheetData><row><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row></sheetData></worksheet>`,
    });
    expect(xlsxToRows(buf)[0]).toEqual(["�", "A"]);
  });

  test("kolom di luar batas Excel dan baris berlebih ditolak", () => {
    const wide = zipStored({
      "xl/worksheets/sheet1.xml": `<worksheet><sheetData><row><c r="XFE1" t="inlineStr"><is><t>x</t></is></c></row></sheetData></worksheet>`,
    });
    expect(() => xlsxToRows(wide)).toThrow(/terlalu banyak kolom/);
    const manyRows = zipStored({
      "xl/worksheets/sheet1.xml": `<worksheet><sheetData>${"<row><c><v>1</v></c></row>".repeat(100_001)}</sheetData></worksheet>`,
    });
    expect(() => xlsxToRows(manyRows)).toThrow(/terlalu banyak baris/);
  });

  test("file .xls lama (OLE) ditolak dengan pesan yang bisa ditindaklanjuti", () => {
    const ole = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0x00, 0x00]);
    expect(isOleBuffer(ole)).toBe(true);
    expect(() => spreadsheetInputToCsvText(ole)).toThrow(/\.xls.*lama/i);
  });
});

describe("normalisasi impor toleran locale", () => {
  test("CSV titik-koma + header Indonesia + tanggal DD/MM/YYYY + desimal koma", () => {
    const rows = parseImportCsv(
      "Alias Anak;Nama Anak;Tanggal Lahir;Jenis Kelamin;Nama Ibu;RT/RW;BB Lahir\n" +
        "BAL-9701;Bima;10/03/2024;Perempuan;Sari;RT 02/RW 05;3,10",
      "children",
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].child_alias).toBe("BAL-9701");
    expect(rows[0].child_name).toBe("Bima");
    expect(rows[0].date_of_birth).toBe("2024-03-10");
    expect(rows[0].sex).toBe("P");
    expect(rows[0].birth_weight_kg).toBe("3.10");
    expect(rows[0].rt_rw).toBe("RT 02/RW 05");
  });

  test("measurements: tanggal + berat/tinggi locale; periode nama bulan menurunkan tanggal ukur", () => {
    const rows = parseImportCsv(
      'Alias Anak,Tanggal Timbang,Berat (kg),Tinggi (cm)\nBAL-9701,15/10/2026,"9,10","82,5"',
      "measurements",
    );
    expect(rows[0].measured_date).toBe("2026-10-15");
    expect(rows[0].weight_kg).toBe("9.10");
    expect(rows[0].height_cm).toBe("82.5");

    const periodOnly = parseImportCsv(
      "child_alias,periode,weight_kg\nBAL-9701,Oktober 2026,9.35",
      "measurements",
    );
    expect(periodOnly[0].period).toBe("2026-10");
    expect(periodOnly[0].measured_date).toBe("2026-10-15");
  });

  test("serial tanggal Excel dan angka ribuan locale", () => {
    expect(excelSerialToIso("44927")).toBe("2023-01-01");
    expect(parseLooseNumber("1.234,5")).toBe("1234.5");
    expect(parseLooseNumber("1,234.5")).toBe("1234.5");
    expect(parseLooseNumber("9,10")).toBe("9.10");
    const rows = parseImportCsv(
      "child_alias,measured_date,weight_kg\nBAL-1,44927,9.1",
      "measurements",
    );
    expect(rows[0].measured_date).toBe("2023-01-01");
  });

  test("status imunisasi Bahasa Indonesia dipetakan ke kanonis", () => {
    const rows = parseImportCsv(
      "child_alias,vaksin,status,tanggal_diberikan\nBAL-1,BCG,Diberikan,05/10/2026\nBAL-1,MR1,Jatuh tempo,",
      "immunizations",
    );
    expect(rows[0].dose_status).toBe("GIVEN");
    expect(rows[0].date_given).toBe("2026-10-05");
    expect(rows[1].dose_status).toBe("DUE");
  });

  test("register lebar: header sinonim berat bulanan menjadi bb_YYYY_MM", () => {
    const csv = mapRegisterCsvText(
      "Alias Anak;Nama Anak;Tanggal Lahir;Berat 2026_10;Berat 2026_11\nBAL-1;Bima;10/03/2024;9,10;9,25",
    );
    const lines = csv.split("\n");
    expect(lines[0]).toContain("bb_2026_10");
    expect(lines[0]).toContain("bb_2026_11");
    expect(lines[0]).toContain("date_of_birth");
    expect(csv).toContain("BAL-1");
  });

  test("sniff delimiter memilih yang dominan di baris header", () => {
    expect(sniffDelimiter("a;b;c")).toBe(";");
    expect(sniffDelimiter("a\tb\tc")).toBe("\t");
    expect(sniffDelimiter("a,b,c")).toBe(",");
  });
});
