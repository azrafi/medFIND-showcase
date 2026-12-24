/**
 * Member 1 - Bulk Inventory Update: reads the first sheet of an uploaded CSV or Excel (.xlsx) file
 * into an array of rows (arrays of cell strings, each with its row number in the file as row.number). No external dependency: .xlsx is a zip of XML files,
 * unpacked here with Node's zlib.
 */
const zlib = require('zlib');
const ApiError = require('./ApiError');

/** RFC 4180 CSV: quoted fields, "" escapes, commas/newlines inside quotes. */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  const s = text.replace(/^﻿/, '');
  for (let i = 0; i < s.length; i += 1) {
    const c = s[i];
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') { field += '"'; i += 1; } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; } else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i += 1;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  rows.forEach((r, i) => { r.number = i + 1; });
  return rows;
}

/** Returns { [path]: Buffer } for the zip entries we need. */
function unzip(buf, wanted) {
  const out = {};
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i -= 1) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw ApiError.badRequest('File is not a valid .xlsx workbook');
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  for (let n = 0; n < count; n += 1) {
    const method = buf.readUInt16LE(p + 10);
    const size = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen);
    if (wanted(name)) {
      const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
      const data = buf.subarray(start, start + size);
      out[name] = method === 0 ? data : zlib.inflateRawSync(data, { maxOutputLength: 20 * 1024 * 1024 });
    }
    p += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

const decodeXml = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  .replace(/&#(\d+);/g, (_m, d) => String.fromCharCode(Number(d)))
  .replace(/&#x([0-9a-f]+);/gi, (_m, h) => String.fromCharCode(parseInt(h, 16))).replace(/&amp;/g, '&');
/** Some programs write <x:row> instead of <row>: drop the prefix so both read the same. */
const readXml = (buf) => buf.toString('utf8').replace(/<(\/?)[A-Za-z_][\w.-]*:/g, '<$1');
const attr = (tag, name) => (tag.match(new RegExp(`(?:^|\\s)${name}="([^"]*)"`)) || [])[1];
// <rPh> holds pronunciation hints, not cell text
const textOf = (xml) => decodeXml([...xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((m) => m[1]).join(''));
const colIndex = (ref) => [...ref.replace(/\d+/g, '')].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;

/** The first visible sheet as shown in Excel. The file names inside the workbook do not follow that order. */
function firstSheet(files) {
  const names = Object.keys(files).filter((n) => n.startsWith('xl/worksheets/')).sort();
  if (!files['xl/workbook.xml'] || !files['xl/_rels/workbook.xml.rels']) return names[0];
  const tags = (name, tag) => [...readXml(files[name]).matchAll(new RegExp(`<${tag}\\b([^>]*)>`, 'g'))].map((m) => m[1]);
  const targets = new Map(tags('xl/_rels/workbook.xml.rels', 'Relationship').map((t) => [attr(t, 'Id'), attr(t, 'Target') || '']));
  for (const sheet of tags('xl/workbook.xml', 'sheet')) {
    const target = targets.get(attr(sheet, '(?:\\w+:)?id')) || '';
    const path = target.startsWith('/') ? target.slice(1) : `xl/${target}`;
    if (files[path] && !/idden/.test(attr(sheet, 'state') || '')) return path;
  }
  return names[0];
}

function parseXlsx(buf) {
  const files = unzip(buf, (n) => /^xl\/(sharedStrings\.xml|workbook\.xml|_rels\/workbook\.xml\.rels|worksheets\/[^/]+\.xml)$/.test(n));
  const sheetName = firstSheet(files);
  if (!sheetName) throw ApiError.badRequest('The workbook has no worksheet');
  const shared = files['xl/sharedStrings.xml']
    ? [...readXml(files['xl/sharedStrings.xml']).matchAll(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g)].map((m) => textOf(m[1] || ''))
    : [];
  const rows = [];
  let number = 0;
  for (const r of readXml(files[sheetName]).matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    number = Number(attr(r[1], 'r')) || number + 1; // empty rows are left out of the file, so count from its own numbers
    const row = [];
    for (const c of (r[2] || '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = c[1];
      const ref = (attrs.match(/\br="([A-Z]+\d+)"/) || [])[1];
      const type = (attrs.match(/\bt="(\w+)"/) || [])[1];
      const body = c[2] || '';
      const v = (body.match(/<v>([\s\S]*?)<\/v>/) || [])[1];
      let value = '';
      if (type === 's') value = shared[Number(v)] ?? '';
      else if (type === 'inlineStr') value = textOf(body);
      else if (v !== undefined) value = decodeXml(v);
      row[ref ? colIndex(ref) : row.length] = value;
    }
    const cells = Array.from(row, (x) => x ?? '');
    cells.number = number;
    rows.push(cells);
  }
  return rows;
}

/** Parses an uploaded file (multer memory file) into rows of strings. */
function readSheet(file) {
  const name = (file.originalname || '').toLowerCase();
  if (name.endsWith('.csv')) return parseCsv(file.buffer.toString('utf8'));
  if (/\.xls[xm]$/.test(name)) {
    try {
      return parseXlsx(file.buffer);
    } catch (err) {
      if (err instanceof ApiError) throw err;
      throw ApiError.badRequest('This Excel file is damaged or protected with a password. Save it again as .xlsx and retry.');
    }
  }
  throw ApiError.badRequest('Upload a .csv or .xlsx file');
}

module.exports = { readSheet, parseCsv, parseXlsx };
