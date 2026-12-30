import { SORTED, unsort } from '../../src/core/unsort.mjs';

// The game accepts trusted release data. Check dimensions before calling its
// fast decoder on an editable local file.
function restore(data) {
  if (data.length < 4 || data.readUInt32LE(0) !== SORTED) return data;
  check(data.length >= 16, 'Incomplete GBNF header');
  const size = data.readUInt32LE(4), length = data.readUInt32LE(8);
  check(size + length + 16 === data.length && length <= limits.json && data.readUInt32LE(12) === 0,
    'Invalid GBNF container');
  const rows = json(data.subarray(16, 16 + length));
  check(Array.isArray(rows) && rows.length <= 512, 'Invalid GBNF table');
  let end = 0;
  for (const row of rows) {
    check(Array.isArray(row) && row.length === 4 && row.every(x => uint(x, size)), 'Invalid GBNF row');
    const [offset, bytes, stride, word] = row;
    check(offset >= end && offset + bytes <= size && bytes > 0 && stride > 0 && bytes % stride === 0 &&
      [0, 1, 2, 4].includes(word) && (!word || (offset % word === 0 && stride % word === 0)),
      'Invalid GBNF range');
    end = offset + bytes;
  }
  return Buffer.from(unsort(data.buffer.slice(data.byteOffset, data.byteOffset + data.length)));
}

// Same GBIN v1 layout as src/core/gbin.ts and tools/common/gbin.py.
// Work with bytes so f16 payloads, signed zero, packed normals and padding survive.
import { gzipSync, gunzipSync } from 'node:zlib';
import { isDeepStrictEqual } from 'node:util';

const MiB = 1024 ** 2;
export const limits = Object.freeze({
  json: 8 * MiB, file: 48 * MiB, city: 128 * MiB, parts: 8, obj: 32 * MiB
});
const widths = { i8: 1, u8: 1, i16: 2, u16: 2, f16: 2, i32: 4, u32: 4, f32: 4 };
export const record = v => !!v && typeof v === 'object' && !Array.isArray(v);
export const uint = (v, max) => Number.isSafeInteger(v) && v >= 0 && v <= max;
export function check(ok, message) { if (!ok) throw Error(message); }

export function utf8(bytes) {
  try { return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes); }
  catch { throw Error('Invalid UTF-8'); }
}

// Preflight before parsing. JSON.parse alone accepts duplicate keys and a very
// small input can describe an impractically deep or wide tree.
export function json(bytes) {
  check(bytes.length <= limits.json, 'JSON exceeds 8 MiB');
  const s = utf8(bytes), stack = [];
  let nodes = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '{' || c === '[') {
      check(stack.length < 64, 'JSON nesting exceeds 64');
      stack.push(c === '{' ? new Set() : null);
      nodes++;
    } else if (c === '}' || c === ']') stack.pop();
    else if (c === ',') nodes++;
    else if (c === '"') {
      const start = i++;
      for (; i < s.length && s[i] !== '"'; i++) if (s[i] === '\\') i++;
      let end = i + 1;
      while (end < s.length && s.charCodeAt(end) <= 32) end++;
      if (s[end] === ':') {
        const keys = stack.at(-1);
        check(keys && i - start <= 1025, 'Invalid or oversized JSON key');
        let key;
        try { key = JSON.parse(s.slice(start, i + 1)); } catch { throw Error('Invalid JSON key'); }
        check(key !== '__proto__' && key !== 'prototype' && key !== 'constructor', 'Reserved JSON key');
        check(!keys.has(key), 'Duplicate JSON key');
        keys.add(key);
      }
    }
    check(nodes <= 1000000, 'Too many JSON entries');
  }
  let v;
  try { v = JSON.parse(s); } catch { throw Error('Invalid JSON'); }
  function walk(x) {
    if (typeof x === 'number') check(Number.isFinite(x), 'Invalid JSON number');
    if (x && typeof x === 'object') for (const k in x) walk(x[k]);
  }
  walk(v);
  return v;
}

function inflate(file, room) {
  check(file.length > 0 && file.length <= limits.file && room > 0, 'Invalid input size');
  if (file[0] !== 31 || file[1] !== 139) {
    check(file.length <= room, 'GBIN exceeds size limit');
    return file;
  }
  check(file.length >= 18 && file.readUInt32LE(file.length - 4) <= room, 'Invalid or oversized gzip');
  let result;
  try { result = gunzipSync(file, { maxOutputLength: room, info: true }); }
  catch { throw Error('Invalid or oversized gzip'); }
  check(result.engine.bytesWritten === file.length && result.buffer.length === file.readUInt32LE(file.length - 4),
    'Expected one complete gzip member');
  return result.buffer;
}

/** decode accepts the complete stored bytes of a file or ordered city slices. */
export function decode(files) {
  check(files.length > 0 && files.length <= limits.parts, 'Invalid number of GBIN parts');
  const cap = files.length === 1 ? limits.file : limits.city;
  let bytes = 0, stored = 0;
  const chunks = files.map(file => {
    stored += file.length;
    check(stored <= cap, 'Too many stored bytes');
    const chunk = inflate(file, Math.min(limits.file, cap - bytes));
    if (files.length > 1) check(chunk !== file && chunk.length, 'Expected gzip city slices');
    const body = restore(chunk);
    bytes += body.length;
    return body;
  });
  const slice = chunks[0].length;
  check(chunks.every((b, i) => b.length === slice || (i === chunks.length - 1 && b.length < slice)),
    'Inconsistent city slice sizes');
  const raw = chunks.length === 1 ? chunks[0] : Buffer.concat(chunks);
  check(raw.length >= 16 && raw.readUInt32LE(0) === 0x4e494247, 'Expected a complete GBIN file');
  check(raw.readUInt32LE(4) === 1, 'Unsupported GBIN version');
  const len = raw.readUInt32LE(8), start = 16 + len;
  check(len % 4 === 0 && start <= bytes && len <= limits.json, 'Invalid GBIN header size');
  const header = json(raw.subarray(16, start));
  check(record(header) && record(header.meta) && record(header.arrays) && Object.keys(header).length === 2,
    'Expected GBIN meta and arrays');
  const { arrays, meta } = header;
  const entries = Object.entries(arrays);
  check(entries.length <= 512, 'Too many arrays');
  const blocks = new Map();
  const ranges = entries.map(([key, d]) => {
    check(key && key.length <= 256 && !/[\u0000-\u001f\u007f]/.test(key), 'Invalid array name');
    check(record(d) && Object.keys(d).length === 3 && typeof d.t === 'string' && Object.hasOwn(widths, d.t),
      'Invalid array descriptor or type');
    const w = widths[d.t];
    check(uint(d.n, bytes) && uint(d.o, bytes) && d.o % w === 0, 'Invalid array count, offset or alignment');
    const end = start + d.o + d.n * w;
    check(end <= bytes, 'Array exceeds payload. For the split city start at city-0.gbin');
    blocks.set(key, raw.subarray(start + d.o, end));
    return [start + d.o, end];
  });
  ranges.sort(([a, b], [c, d]) => a - c || b - d);
  let prev = start;
  for (const [a, b] of [...ranges, [bytes, bytes]]) {
    check(a >= prev, 'Overlapping arrays');
    check(a - prev <= 15 && !raw.subarray(prev, a).some(Boolean), 'Invalid padding or trailing bytes');
    prev = b;
  }
  return { raw, meta, arrays, blocks, start, flags: raw.readUInt32LE(12), gzip: files[0][0] === 31 && files[0][1] === 139,
    slice: chunks.length > 1 ? slice : 0, stored };
}

const attribution = /^(database|copyright|attribution|credits?|licen[sc]e|provenance)$/i;

// Array descriptors and body layout are fixed. The original header stays
// byte-for-byte intact when only a payload array is edited.
export function replaceMeta(doc, meta) {
  check(record(meta), 'meta.json must be an object');
  for (const key of Object.keys(doc.meta)) {
    if (attribution.test(key)) check(isDeepStrictEqual(meta[key], doc.meta[key]), 'Keep the original attribution fields');
  }
  if (JSON.stringify(meta) === JSON.stringify(doc.meta)) return doc.raw;
  const body = doc.raw.subarray(doc.start);
  const bytes = Buffer.from(JSON.stringify({ meta, arrays: doc.arrays }));
  const len = Math.ceil(bytes.length / 16) * 16;
  check(len <= limits.json && 16 + len + body.length <= (doc.slice ? limits.city : limits.file), 'Edited header is too large');
  const header = Buffer.alloc(16 + len, 32);
  doc.raw.copy(header, 0, 0, 16);
  header.writeUInt32LE(len, 8);
  bytes.copy(header, 16);
  return Buffer.concat([header, body]);
}

export function encode(doc, raw) {
  const width = doc.slice || raw.length;
  check(width > 0 && Math.ceil(raw.length / width) <= limits.parts, 'Too many output slices');
  const files = [];
  for (let i = 0; i < raw.length; i += width) {
    const part = raw.subarray(i, i + width);
    files.push(doc.gzip ? gzipSync(part, { level: 6 }) : part);
  }
  // Apply the very same bounded reader to the final output before writing it.
  check(decode(files).raw.equals(raw), 'GBIN self-check failed');
  return files;
}
