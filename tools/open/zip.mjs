// A small, deterministic subset of ZIP32. These assets already include gzip,
// Ogg, WebP, etc. Storing entries verbatim avoids codec/version differences and
// lets us validate every byte of the ZIP framing without running a decompressor.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { crc32 } from 'node:zlib';
import { check, checkName, directory, maxFile, maxPath, maxZip, noticeInfo, noticePrefix,
  readExactly, readFile, register, sha256, stat } from './catalog.mjs';

function localHeader(name, data) {
  const length = Buffer.byteLength(name);
  const buf = Buffer.alloc(30 + length);
  buf.writeUInt32LE(0x04034b50);
  buf.writeUInt16LE(20, 4);
  if (length !== name.length) buf.writeUInt16LE(0x800, 6); // UTF-8
  buf.writeUInt16LE(33, 12); // 1980-01-01 00:00:00 DOS time, no timezone
  buf.writeUInt32LE(crc32(data), 14);
  buf.writeUInt32LE(data.length, 18);
  buf.writeUInt32LE(data.length, 22);
  buf.writeUInt16LE(length, 26);
  buf.write(name, 30, 'utf8');
  return buf;
}

function centralHeader(local, offset) {
  const buf = Buffer.alloc(46 + local.length - 30);
  buf.writeUInt32LE(0x02014b50);
  buf.writeUInt16LE(20, 4);
  local.copy(buf, 6, 4, 30);
  buf.writeUInt32LE(offset, 42);
  local.copy(buf, 46, 30);
  return buf;
}

function trailer(entries, offset) {
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(entries.reduce((n, buf) => n + buf.length, 0), 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...entries, end]);
}

export function writeAll(fd, buf) {
  for (let at = 0; at < buf.length;) {
    const n = fs.writeSync(fd, buf, at, buf.length - at);
    check(n, 'Could not write file');
    at += n;
  }
}

export function makeZip(root, file, entries) {
  const hash = createHash('sha256');
  const central = [], index = [];
  let bytes = 0, unpackedBytes = 0;
  const fd = fs.openSync(file, 'wx');
  function put(buf) {
    bytes += buf.length;
    check(bytes < maxZip, 'Archive exceeds size limit');
    hash.update(buf);
    writeAll(fd, buf);
  }
  try {
    for (const { name, size, source = name, base = root, digest } of entries) {
      check(stat(base)?.isDirectory(), `Source directory missing or linked: ${base}`);
      const dir = directory(base, path.posix.dirname(source));
      check(dir, `Source directory disappeared: ${name}`);
      const data = readFile(path.join(dir, path.posix.basename(source)));
      const fileHash = sha256(data);
      check(data.length === size && (!digest || digest === fileHash), `Source changed during packaging: ${name}`);
      const header = localHeader(name, data);
      central.push(centralHeader(header, bytes));
      put(header);
      put(data);
      index.push([name, size, fileHash]);
      unpackedBytes += size;
    }
    put(trailer(central, bytes));
  } finally { fs.closeSync(fd); }
  return { bytes, files: index.length, unpackedBytes, sha256: hash.digest('hex'),
    indexSha256: sha256(JSON.stringify(index)) };
}

// The optional local file index is also authenticated by the checked-in lock.
export function checkIndex(index, pack, paths) {
  check(Array.isArray(index) && index.length === pack.files &&
    sha256(JSON.stringify(index)) === pack.indexSha256, 'Incorrect file index SHA-256');
  let last = '', total = 0;
  const notices = [];
  for (const entry of index) {
    check(Array.isArray(entry) && entry.length === 3, 'Invalid file index');
    const [name, size, digest] = entry;
    check(typeof name === 'string' && name > last &&
      Number.isSafeInteger(size) && size >= 0 && size <= maxFile &&
      typeof digest === 'string' && /^[a-f0-9]{64}$/.test(digest), 'Invalid or misordered file index');
    checkName(name, pack.name);
    if (name.startsWith('licenses/')) notices.push([name.slice(noticePrefix(pack.name).length), size, digest]);
    register(paths, name);
    total += size;
    last = name;
  }
  check(total === pack.unpackedBytes, 'Wrong total uncompressed size');
  if (pack.notices || notices.length) {
    const info = noticeInfo(notices);
    check(pack.notices && Object.keys(info).every(k => info[k] === pack.notices[k]),
      'Missing or mismatched license notices');
  }
}

// Require exactly the headers we write, including the entire central directory.
// No path from a ZIP is used for I/O until the whole pack has passed validation.
export function inspectZip(fd, pack) {
  check(fs.fstatSync(fd).size === pack.bytes, `Expected ${pack.bytes} bytes`);
  const hash = createHash('sha256');
  const index = [], central = [], offsets = [];
  let pos = 0;
  function take(size) {
    check(pos + size <= pack.bytes, 'Truncated ZIP');
    const data = readExactly(fd, size, pos);
    hash.update(data);
    pos += size;
    return data;
  }
  for (let i = 0; i < pack.files; i++) {
    const start = pos;
    const header = take(30);
    const length = header.readUInt16LE(26);
    const size = header.readUInt32LE(18);
    check(length > 0 && length <= maxPath && size <= maxFile && header.readUInt16LE(8) === 0 &&
      header.readUInt32LE(22) === size, 'Unsupported ZIP compression, name or size');
    const rawName = take(length);
    const name = rawName.toString('utf8');
    check(Buffer.from(name).equals(rawName), 'Invalid UTF-8 name');
    checkName(name, pack.name);
    offsets.push(pos);
    const data = take(size);
    const local = localHeader(name, data);
    check(header.equals(local.subarray(0, 30)), `Bad ZIP header or CRC-32: ${name}`);
    central.push(centralHeader(local, start));
    index.push([name, size, sha256(data)]);
  }
  const end = trailer(central, pos);
  check(take(end.length).equals(end) && pos === pack.bytes, 'Invalid ZIP directory or trailing data');
  check(hash.digest('hex') === pack.sha256, 'Incorrect archive SHA-256');
  checkIndex(index, pack, new Map());
  return { index, offsets };
}
