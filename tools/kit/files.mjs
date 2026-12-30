// Paths in GBIN and workspace metadata are data, never filesystem arguments.
// Run on a local, stable checkout. Outputs are deliberately create-only.
import fs from 'node:fs';
import { check, decode, limits, uint } from './format.mjs';

const reserved = /^(?:aux|con|nul|prn|com[0-9]|lpt[0-9])(?:\.|$)/i;
export function workspace(name) {
  check(typeof name === 'string' && /^[a-zA-Z0-9][\w-]{0,47}$/.test(name) && !reserved.test(name),
    'Use a simple workspace name of 1 to 48 letters, digits, underscores or dashes, starting with a letter or digit');
  return 'assets_src/' + name;
}

export function validateSource(source) {
  check(typeof source === 'string' && source.length <= 240 && /^(?:public|assets_src)\/.+\.(?:gbin|gmdl)$/.test(source),
    'Expected a local .gbin or .gmdl under public/ or assets_src/');
  const parts = source.split('/');
  check(parts.length <= 12 && parts.every(part => /^[\w-][\w.-]{0,94}$/.test(part) && !reserved.test(part) && !part.endsWith('.')),
    'Unsafe asset path. Use forward slashes and plain filenames');
  if (/^city-\d+\.gbin$/.test(parts.at(-1))) check(/^city-[0-7]\.gbin$/.test(parts.at(-1)), 'Expected city-0.gbin through city-7.gbin');
}

function directory(path) {
  check(fs.lstatSync(path).isDirectory(), 'Expected a real directory without symlinks');
}

function parents(file) {
  const parts = file.split('/');
  for (let i = 1; i < parts.length; i++) directory(parts.slice(0, i).join('/'));
}

export function read(file, max = limits.file, exact = false) {
  parents(file);
  const stat = fs.lstatSync(file);
  check(stat.isFile(), 'Expected a regular file without symlinks');
  const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
  try {
    const current = fs.fstatSync(fd);
    check(current.isFile() && current.dev === stat.dev && current.ino === stat.ino, 'Input changed while opening');
    check(uint(current.size, max) && (!exact || current.size === max), 'Unexpected file size for ' + file);
    const buf = Buffer.alloc(current.size);
    for (let done = 0; done < buf.length;) {
      const n = fs.readSync(fd, buf, done, buf.length - done, done);
      check(n, 'Short read for ' + file);
      done += n;
    }
    check(fs.fstatSync(fd).size === buf.length, 'File changed during read');
    return buf;
  } finally { fs.closeSync(fd); }
}

export function readParts(paths) {
  check(paths.length > 0 && paths.length <= limits.parts, 'Too many city parts');
  let remaining = limits.city;
  return paths.map(file => {
    const bytes = read(file, Math.min(limits.file, remaining));
    remaining -= bytes.length;
    return bytes;
  });
}

export function sourceFiles(source) {
  validateSource(source);
  if (!source.endsWith('/city-0.gbin')) return [read(source)];
  parents(source);
  // Current city files are independent. A legacy city starts with an incomplete
  // GBIN which must be decoded with the remaining numbered gzip slices.
  const first = read(source);
  try { decode([first]); return [first]; }
  catch { /* Check the complete legacy stream below. */ }
  const paths = [];
  for (let i = 0; i <= limits.parts; i++) {
    const file = source.slice(0, -6) + i + '.gbin';
    if (fs.lstatSync(file, { throwIfNoEntry: false })) {
      check(paths.length === i, 'Missing city slice');
      paths.push(file);
    }
  }
  check(paths.length, 'Missing city-0.gbin');
  return readParts(paths);
}

const credits = [
  'GARÚA © 2026 Adam Rosler and GARÚA contributors.',
  'Keep the applicable notices from LICENSE, docs/open/ and your pack’s licenses/ folder.',
  'Third-party art, fonts, performances and data retain their own terms.',
  'Map database © OpenStreetMap contributors and Overture Maps Foundation,',
  'including Microsoft and Google Open Buildings. ODbL applies to OSM data.',
  'https://www.openstreetmap.org/copyright  https://docs.overturemaps.org/attribution/',
  'https://opendatacommons.org/licenses/odbl/1-0/',
  'City rights review pending. See docs/open/DATA.md before any reuse.',
  'See docs/open/GRAPHICS.md and docs/open/PERFORMANCES.md for asset credits.'
].join('\n');

export function output(name, source, contents) {
  const dir = workspace(name);
  try { fs.mkdirSync('assets_src', { mode: 0o700 }); }
  catch (e) { if (e.code !== 'EEXIST') throw e; }
  directory('assets_src');
  try { fs.mkdirSync(dir, { mode: 0o700 }); }
  catch (e) {
    if (e.code === 'EEXIST') throw Error('Output already exists. Choose a new workspace name');
    throw e;
  }
  contents.set('CREDITS.txt', 'Source file ' + source + '\n\n' + credits + '\n');
  for (const [file, bytes] of contents) {
    check(/^[\w-]+\.[a-z]+$/.test(file), 'Invalid output name');
    parents(dir + '/' + file);
    fs.writeFileSync(dir + '/' + file, bytes, { flag: 'wx', mode: 0o600 });
  }
  console.log('Created ' + dir + '/');
}
