// Shared contract for the public asset packs. Paths in a ZIP always use "/".
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

export const MiB = 1024 * 1024;
export const maxFile = 25 * MiB; // Pages per-file limit
export const maxZip = 600 * MiB;
export const maxFiles = 20_000;
export const maxPath = 240; // UTF-8 bytes in the ZIP
const roots = new Map([
  ['anim', /\.gbin$/],
  ['audio', /\.(json|ogg)$/],
  ['chars', /\.(gmdl|json)$/],
  ['data', /^(?:data\/addressforall\/(?:addresses\.json|doors\.(?:json|geojson)|provenance\.json|ATTRIBUTION\.md)|data\/(?!addressforall\/).+\.(?:gbin|json|webp|woff2))$/],
  ['fonts', /(?:\.woff2|-OFL\.txt)$/],
  ['mobile', /^mobile\/(?:art|audio|interior|models|nav|story|trips|world)\/.+\.(gbin|glb|jpg|json|m4a|mp3|png|webp)$/],
  ['models', /\.(gmdl|json)$/],
  ['tex', /\.(bin|gbin|gtex|json|mip|png|woff2)$/],
]);

export function check(ok, message) {
  if (!ok) throw Error(message);
}

export function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

export function urlFor(tag, name) {
  check(typeof tag === 'string' && /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(tag) &&
    !tag.includes('..') && !tag.endsWith('.'), 'Expected a simple release tag such as v1.0.0');
  return `https://github.com/Adam-Rosler/garua/releases/download/${tag}/${name}`;
}

function portable(name, notice = false) {
  return Buffer.byteLength(name) <= maxPath && name.split('/').every(part =>
    (notice ? /^[^ .<>:"\\|?*\x00-\x1f\x7f][^<>:"\\|?*\x00-\x1f\x7f]*$/u.test(part) :
      /^[A-Za-z0-9_-][A-Za-z0-9._-]*$/.test(part)) &&
    !/[. ]$/.test(part) && !/^(?:con|aux|prn|nul|com[0-9¹²³]|lpt[0-9¹²³]) *(?:\.|$)/i.test(part));
}

export function family(name) {
  const [root, sub] = name.split('/');
  check(portable(name) && sub && roots.get(root)?.test(name), `Unsafe or unsupported asset: ${JSON.stringify(name)}`);
  // This independent, optional CC BY overlay stays out of the base ODbL files.
  if (root === 'data' && sub === 'addressforall') return 'addressforall';
  if (root === 'data' || (root === 'mobile' && ['nav', 'world', 'trips'].includes(sub))) return 'geo';
  if (root === 'anim' || root === 'chars') return 'characters';
  if (root !== 'tex') return root;
  if (sub === 'chars') return 'tex-characters';
  if (sub === 'props_ph' || sub === 'props_custom') return 'tex-props';
  if (['world', 'veg', 'buildings'].includes(sub)) return 'tex-world';
  return 'tex-scene';
}

export const noticePrefix = zip => 'licenses/' + zip.slice(0, -4) + '/';
export const destination = name => name.startsWith('licenses/') ?
  '.garua-assets/notices/' + name.slice('licenses/'.length) : 'public/' + name;

// A ZIP may carry exactly its own notice tree. Files below that prefix never
// become executable application files, even if a license bundle includes code.
export function checkName(name, zip) {
  if (name.startsWith('licenses/')) {
    check(name.startsWith(noticePrefix(zip)) && portable(name, true), `Unsafe notice: ${JSON.stringify(name)}`);
  } else {
    check(family(name) === zip.slice(6).replace(/(?:-\d\d)?\.zip$/, ''), `Wrong asset family: ${name}`);
  }
}

// A second spelling of a path or parent can alias another entry on Windows/macOS.
export function register(paths, name) {
  let parent = '';
  for (const part of name.split('/')) {
    parent += (parent ? '/' : '') + part;
    const key = parent.normalize('NFC').toLowerCase();
    const previous = paths.get(key);
    check(!previous || (parent !== name && previous === parent + '/'), `Conflicting asset path: ${name}`);
    paths.set(key, parent === name ? parent : parent + '/');
  }
}

export const stat = file => fs.lstatSync(file, { throwIfNoEntry: false });

// Walk down from the chosen checkout one directory at a time. lstat rejects
// symlinks and directory junctions, including ones above a missing leaf.
export function directory(root, rel, create = false) {
  let dir = root;
  for (const part of rel.split('/')) {
    dir = path.join(dir, part);
    let s = stat(dir);
    if (!s) {
      if (!create) return;
      try { fs.mkdirSync(dir); }
      catch (err) { if (err.code !== 'EEXIST') throw err; }
      s = stat(dir);
    }
    check(s?.isDirectory(), `Expected a directory without links: ${dir}`);
  }
  return dir;
}

export function openFile(file, flags = fs.constants.O_RDONLY) {
  const before = stat(file);
  check(before?.isFile(), `Expected a regular file without links: ${file}`);
  const fd = fs.openSync(file, flags | (fs.constants.O_NOFOLLOW ?? 0));
  try {
    const after = fs.fstatSync(fd);
    check(after.isFile() && after.dev === before.dev && after.ino === before.ino,
      `File changed while opening: ${file}`);
    return fd;
  } catch (err) {
    fs.closeSync(fd);
    throw err;
  }
}

export function readExactly(fd, length, offset) {
  const data = Buffer.allocUnsafe(length);
  for (let pos = 0; pos < length;) {
    const n = fs.readSync(fd, data, pos, length - pos, offset + pos);
    check(n, 'Unexpected end of file');
    pos += n;
  }
  return data;
}

export function readFile(file, limit = maxFile) {
  const fd = openFile(file);
  try {
    const { size } = fs.fstatSync(fd);
    check(size <= limit, `Oversized file: ${file}`);
    return readExactly(fd, size, 0);
  } finally { fs.closeSync(fd); }
}

export function readNotices(root, sources) {
  check(stat(root)?.isDirectory(), `Expected a licenses directory without links: ${root}`);
  const paths = new Map(), index = [];
  function visit(dir, prefix) {
    for (const child of fs.readdirSync(dir)) {
      // macOS can return decomposed Unicode names. Store the same UTF-8 name
      // on every platform while opening the spelling present on this disk.
      const source = prefix + child;
      const name = source.normalize('NFC');
      const file = path.join(dir, child);
      const s = stat(file);
      check(portable(name, true) && (s?.isFile() || s?.isDirectory()), `Unsafe notice or link: ${file}`);
      if (s.isDirectory()) visit(file, source + '/');
      else {
        register(paths, source);
        check(index.length < maxFiles, 'Too many notice files');
        const data = readFile(file);
        sources?.set(name, source);
        index.push([name, data.length, sha256(data)]);
      }
    }
  }
  visit(root, '');
  return index.sort(([a], [b]) => a < b ? -1 : 1);
}

export function noticeInfo(index) {
  return { files: index.length, bytes: index.reduce((n, row) => n + row[1], 0),
    indexSha256: sha256(JSON.stringify(index)) };
}

export function splitPack(entries, notices) {
  // Reserve both copies of each notice path before assigning part numbers.
  const base = 22 + (notices ? notices.bytes + notices.files * (76 + 2 * maxPath) : 0);
  let part = [], bytes = base;
  const parts = [part];
  for (const entry of entries.sort((a, b) => a.name < b.name ? -1 : 1)) {
    const length = 30 + 46 + 2 * entry.name.length + entry.size;
    check(base + length < maxZip, `Notices leave no room for ${entry.name}`);
    if (bytes + length >= maxZip) {
      part = [];
      parts.push(part);
      bytes = base;
    }
    part.push(entry);
    bytes += length;
  }
  return parts;
}

// The same layout lets a checkout with no installer cache verify a manual unzip.
export function plan(root, build = false, notices) {
  const groups = new Map();
  const paths = new Map();
  let count = 0;
  function visit(name) {
    const file = path.join(root, name);
    const s = stat(file);
    if (!build && (!portable(name) || (s?.isFile() && !roots.get(name.split('/')[0]).test(name)))) return;
    check(portable(name) && (s?.isDirectory() || s?.isFile()), `Unsafe file or link: ${file}`);
    if (s.isDirectory()) {
      for (const child of fs.readdirSync(file)) visit(name + '/' + child);
      return;
    }
    const key = family(name);
    register(paths, name);
    check(++count <= maxFiles && s.size <= maxFile, `Pages asset limits exceeded at ${name}`);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ name, size: s.size });
  }
  for (const dir of roots.keys()) {
    if (!build && !stat(path.join(root, dir))) continue;
    const before = count;
    visit(dir);
    if (build) check(count > before, `Empty asset folder: ${dir}`);
  }
  if (build) {
    for (const name of ['data/city/city-0.gbin', 'mobile/nav/chart.json', 'mobile/world/grid.gbin', 'mobile/trips/charts.json']) {
      check(paths.get(name) === name, `Use a verified Pages export. Missing ${name}`);
    }
    check(!paths.has('data/city/city.gbin'), 'Expected only the split Pages city');
  }
  const packs = new Map();
  for (const key of [...groups.keys()].sort()) {
    const parts = splitPack(groups.get(key), notices);
    parts.forEach((part, i) => {
      const suffix = parts.length === 1 ? '' : '-' + String(i + 1).padStart(2, '0');
      packs.set(`garua-${key}${suffix}.zip`, part);
    });
  }
  return packs;
}

export function totals(packs) {
  const sum = key => packs.reduce((n, p) => n + p[key], 0);
  return { files: sum('files'), bytes: sum('bytes'), unpackedBytes: sum('unpackedBytes') };
}

export function validate(lock) {
  check(lock?.version === 1 && Array.isArray(lock.packs) && lock.packs.length > 0 &&
    lock.packs.length <= 64, 'Invalid assets.lock.json version or pack count');
  const names = new Set();
  const digest = v => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v);
  const notices = lock.notices;
  if (notices !== undefined) {
    check(Number.isSafeInteger(notices?.files) && notices.files > 0 && notices.files <= maxFiles &&
      Number.isSafeInteger(notices.bytes) && notices.bytes >= 0 && notices.bytes < maxZip &&
      digest(notices.indexSha256), 'Invalid notice metadata');
  }
  for (const p of lock.packs) {
    check(typeof p?.name === 'string' && /^garua-[a-z]+(?:-[a-z]+)?(?:-\d\d)?\.zip$/.test(p.name) &&
      !names.has(p.name) && p.url === urlFor(lock.tag, p.name) && digest(p.sha256) && digest(p.indexSha256) &&
      Number.isSafeInteger(p.bytes) && p.bytes < maxZip && Number.isSafeInteger(p.files) && p.files > (notices?.files ?? 0) &&
      Number.isSafeInteger(p.unpackedBytes) && p.unpackedBytes >= (notices?.bytes ?? 0) && p.unpackedBytes <= p.files * maxFile &&
      p.bytes >= 22 + p.files * 76 + p.unpackedBytes && p.bytes <= 22 + p.files * (76 + 2 * maxPath) + p.unpackedBytes,
      'Invalid entry in assets.lock.json');
    names.add(p.name);
  }
  const expected = totals(lock.packs);
  const assets = expected.files - (notices?.files ?? 0) * lock.packs.length;
  if (notices) {
    check(lock.assets?.files === assets &&
      lock.assets.bytes === expected.unpackedBytes - notices.bytes * lock.packs.length, 'Invalid public asset totals');
  }
  check(assets <= maxFiles && Object.keys(expected).every(k => lock[k] === expected[k]),
    'Invalid totals in assets.lock.json');
  return lock;
}
