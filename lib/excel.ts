import { inflateRawSync } from 'node:zlib';
import { check } from './validation';
const xmlEscape = (v: unknown) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const xmlText = (s: string) => s.replace(/&#(x[0-9a-f]+|\d+);/gi, (_, n) => String.fromCodePoint(n[0].toLowerCase() === 'x' ? parseInt(n.slice(1), 16) : Number(n))).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
function crc32(data: Buffer) { let c = 0xffffffff; for (const b of data) { c ^= b; for (let i = 0; i < 8; i++) c = (c >>> 1) ^ ((c & 1) ? 0xedb88320 : 0); } return (c ^ 0xffffffff) >>> 0; }
function zip(files: Record<string, string>) {
  const entries: Buffer[] = [], directory: Buffer[] = []; let offset = 0;
  for (const [filename, value] of Object.entries(files)) {
    const name = Buffer.from(filename), data = Buffer.from(value), crc = crc32(data), header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50); header.writeUInt16LE(20, 4); header.writeUInt32LE(crc, 14); header.writeUInt32LE(data.length, 18); header.writeUInt32LE(data.length, 22); header.writeUInt16LE(name.length, 26);
    entries.push(header, name, data);
    const central = Buffer.alloc(46); central.writeUInt32LE(0x02014b50); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6); central.writeUInt32LE(crc, 16); central.writeUInt32LE(data.length, 20); central.writeUInt32LE(data.length, 24); central.writeUInt16LE(name.length, 28); central.writeUInt32LE(offset, 42); directory.push(central, name); offset += header.length + name.length + data.length;
  }
  const cd = Buffer.concat(directory), end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50); end.writeUInt16LE(Object.keys(files).length, 8); end.writeUInt16LE(Object.keys(files).length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...entries, cd, end]);
}
export function createWorkbook(rows: unknown[][]) {
  const column = (index: number): string => index < 26 ? String.fromCharCode(65 + index) : column(Math.floor(index / 26) - 1) + column(index % 26);
  const sheet = rows.map((row, i) => `<row r="${i + 1}">${row.map((v, j) => `<c r="${column(j)}${i + 1}" t="inlineStr"><is><t xml:space="preserve">${xmlEscape(v)}</t></is></c>`).join('')}</row>`).join('');
  return zip({
    '[Content_Types].xml': '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    '_rels/.rels': '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    'xl/workbook.xml': '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Soal" sheetId="1" r:id="rId1"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels': '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    'xl/worksheets/sheet1.xml': `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheet}</sheetData></worksheet>`,
  });
}
export function readWorkbook(buffer: Buffer): Record<string, string>[] {
  check(buffer.length <= 1500000, 'File Excel maksimal 1,5 MB');
  let end = -1; for (let i = buffer.length - 22; i >= Math.max(0, buffer.length - 65557); i--) if (buffer.readUInt32LE(i) === 0x06054b50) { end = i; break; }
  check(end >= 0, 'Gunakan file .xlsx yang valid (bukan .xls lama)');
  const count = buffer.readUInt16LE(end + 10); let cursor = buffer.readUInt32LE(end + 16), total = 0; const files = new Map<string, string>();
  check(count < 1000, 'Workbook terlalu kompleks');
  for (let i = 0; i < count; i++) {
    check(cursor + 46 <= buffer.length && buffer.readUInt32LE(cursor) === 0x02014b50, 'Struktur Excel tidak valid');
    const size = buffer.readUInt32LE(cursor + 20), inflated = buffer.readUInt32LE(cursor + 24), method = buffer.readUInt16LE(cursor + 10), nameSize = buffer.readUInt16LE(cursor + 28), extra = buffer.readUInt16LE(cursor + 30), comment = buffer.readUInt16LE(cursor + 32), local = buffer.readUInt32LE(cursor + 42);
    const name = buffer.subarray(cursor + 46, cursor + 46 + nameSize).toString(); cursor += 46 + nameSize + extra + comment;
    total += inflated; check(total <= 16000000 && local + 30 <= buffer.length, 'Ukuran workbook terlalu besar');
    if (!['xl/worksheets/sheet1.xml', 'xl/sharedStrings.xml'].includes(name)) continue;
    check(buffer.readUInt32LE(local) === 0x04034b50, 'Header Excel tidak valid');
    const at = local + 30 + buffer.readUInt16LE(local + 26) + buffer.readUInt16LE(local + 28); check(at + size <= buffer.length, 'Isi Excel terpotong');
    const data = buffer.subarray(at, at + size); check(method === 0 || method === 8, 'Kompresi workbook tidak didukung');
    const value = (method === 8 ? inflateRawSync(data, { maxOutputLength: 16000000 }) : data).toString('utf8'); check(!/<!DOCTYPE|<!ENTITY/i.test(value), 'Deklarasi XML tidak didukung'); files.set(name, value);
  }
  const strings = [...(files.get('xl/sharedStrings.xml') ?? '').matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map(m => [...m[1].matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map(t => xmlText(t[1])).join(''));
  const sheet = files.get('xl/worksheets/sheet1.xml'); check(sheet, 'Sheet pertama tidak ditemukan');
  const rows: string[][] = [];
  for (const row of sheet.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const values: string[] = [];
    for (const cell of row[1].matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/g)) {
      check(!/<f\b/.test(cell[2]), 'Formula Excel tidak didukung; gunakan nilai biasa');
      const ref = /\br="([A-Z]+)\d+"/.exec(cell[1]); if (!ref) continue;
      const index = [...ref[1]].reduce((n, char) => n * 26 + char.charCodeAt(0) - 64, 0) - 1;
      const raw = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(cell[2])?.[1] ?? '';
      values[index] = /\bt="s"/.test(cell[1]) ? strings[Number(raw)] ?? '' : /\bt="inlineStr"/.test(cell[1]) ? [...cell[2].matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map(t => xmlText(t[1])).join('') : xmlText(raw);
    }
    if (values.some(Boolean)) rows.push(values); check(rows.length <= 1001, 'Maksimal 1.000 soal per impor');
  }
  const headers = rows.shift() ?? []; check(headers.includes('code') && headers.includes('question'), 'Gunakan header template Excel A-CAT');
  return rows.map(row => Object.fromEntries(headers.map((header, i) => [header, row[i] ?? ''])));
}
export const questionHeaders = ['code', 'question', 'assessmentType', 'category', 'subcategory', 'classification', 'mode', 'difficulty', 'status', 'optionA', 'optionB', 'optionC', 'optionD', 'optionE', 'correctKey', 'scores', 'explanation', 'mediaUrl', 'a', 'b', 'c'];
