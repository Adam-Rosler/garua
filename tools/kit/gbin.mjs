#!/usr/bin/env node
// Run from your GARÚA checkout. No downloads, installation or server.
import { isDeepStrictEqual } from 'node:util';
import { check, decode, encode, json, limits, record, replaceMeta, uint } from './format.mjs';
import { output, read, readParts, sourceFiles, validateSource, workspace } from './files.mjs';
import { exportOBJ, importOBJ, models } from './mesh.mjs';

const help = [
  'GARÚA GBIN kit · Node.js 22.12+',
  '  node tools/kit/gbin.mjs inspect <asset>',
  '  node tools/kit/gbin.mjs unpack <asset> <work>',
  '  node tools/kit/gbin.mjs pack <work> <new>',
  '  node tools/kit/gbin.mjs export-obj <asset> <model> <work> [lod]',
  '  node tools/kit/gbin.mjs import-obj <work> <new> [--normals]',
  '',
  'Read .gbin and .gmdl files under public/ or assets_src/. Use forward slashes.',
  'Choose one numbered city file. For a legacy split stream, pass city-0.gbin.',
  'Each new folder goes under assets_src/. See ASSETS.md for limits and credits.'
].join('\n');

const bin = i => 'array-' + String(i).padStart(3, '0') + '.bin';
const original = i => 'source-' + i + '.bin';
const pretty = x => JSON.stringify(x, null, 2) + '\n';

function index(doc, source, parts, selection) {
  return {
    kit: 1, source, parts, selection, version: 1, flags: doc.flags, gzip: doc.gzip,
    storedBytes: doc.stored, decodedBytes: doc.raw.length,
    arrays: Object.entries(doc.arrays).map(([key, { t, o, n }], i) => ({
      key, type: t, count: n, offset: o, bytes: doc.blocks.get(key).length,
      ...(selection ? {} : { file: bin(i) })
    }))
  };
}

function extract(cmd, source, name, selection = null) {
  const files = sourceFiles(source), doc = decode(files);
  const info = index(doc, source, files.length, selection);
  if (cmd === 'inspect') {
    for (const entry of info.arrays) delete entry.file;
    const kind = doc.meta.kind;
    const keys = Object.keys(doc.meta);
    return console.log(pretty({ ...info, kind: typeof kind === 'string' ? kind.slice(0, 80) : null,
      metadata: keys.slice(0, 128), meshes: models(doc).slice(0, 512) }).trimEnd());
  }
  const filesOut = new Map([['index.json', pretty(info)]]);
  files.forEach((file, i) => filesOut.set(original(i), file));
  if (selection) filesOut.set('mesh.obj', exportOBJ(doc, selection));
  else {
    const compact = JSON.stringify(doc.meta);
    filesOut.set('meta.json', compact.length <= 65536 ? pretty(doc.meta) : compact + '\n');
    let i = 0;
    for (const block of doc.blocks.values()) filesOut.set(bin(i++), block);
  }
  output(name, source, filesOut);
}

function build(name, target, obj, normals) {
  const dir = workspace(name) + '/';
  const info = json(read(dir + 'index.json', 2 ** 20));
  check(record(info) && uint(info.parts, limits.parts) && info.parts > 0, 'Invalid workspace index');
  validateSource(info.source); // An informational label only. Never open the recorded path.
  const files = readParts(Array.from({ length: info.parts }, (_, i) => dir + original(i)));
  const doc = decode(files);
  let selection = null;
  if (obj) {
    check(record(info.selection), 'Use an export-obj workspace');
    selection = { name: info.selection.name, lod: info.selection.lod };
  } else check(info.selection === null, 'Use an unpack workspace');
  check(isDeepStrictEqual(info, index(doc, info.source, files.length, selection)), 'Changed index or mismatched source files');
  let meta, changed = false;
  if (obj) {
    ({ meta, changed } = importOBJ(doc, selection, read(dir + 'mesh.obj', limits.obj), normals));
  } else {
    meta = json(read(dir + 'meta.json', limits.json));
    let i = 0;
    for (const block of doc.blocks.values()) {
      const data = read(dir + bin(i++), block.length, true);
      if (!block.equals(data)) { data.copy(block); changed = true; }
    }
  }
  const raw = replaceMeta(doc, meta);
  // Even the original gzip wrapper is reproduced when there were no edits.
  const result = !changed && raw === doc.raw ? files : encode(doc, raw);
  const out = new Map();
  if (doc.slice || info.source.endsWith('/city-0.gbin')) result.forEach((data, i) => out.set('city-' + i + '.gbin', data));
  else if (/[/]city-[1-7]\.gbin$/.test(info.source)) out.set(info.source.split('/').at(-1), result[0]);
  else out.set(info.source.endsWith('.gmdl') ? 'model.gmdl' : 'asset.gbin', result[0]);
  output(target, info.source, out);
}

function run([cmd, ...args]) {
  if (!cmd || cmd === '--help' || cmd === '-h') return console.log(help);
  const [a, b, c, d] = args;
  if (cmd === 'inspect' && args.length === 1) return extract(cmd, a);
  if (cmd === 'unpack' && args.length === 2) return extract(cmd, a, b);
  if (cmd === 'pack' && args.length === 2) return build(a, b, false, false);
  if (cmd === 'export-obj' && (args.length === 3 || (args.length === 4 && /^(?:0|[1-9]\d?)$/.test(d)))) {
    return extract(cmd, a, c, { name: b, lod: Number(d || 0) });
  }
  if (cmd === 'import-obj' && (args.length === 2 || (args.length === 3 && c === '--normals'))) {
    return build(a, b, true, c === '--normals');
  }
  throw Error('Invalid arguments. Try node tools/kit/gbin.mjs --help');
}

try { run(process.argv.slice(2)); }
catch (e) { console.error('GBIN kit · ' + e.message); process.exitCode = 1; }
