import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { checkName, family, maxFile, maxZip, register, sha256, splitPack, validate } from './catalog.mjs';
import { download } from './download.mjs';
import { inspectZip } from './zip.mjs';

test('the optional address layer has its own archive and known files', () => {
  const names = ['addresses.json','doors.json','doors.geojson','provenance.json','ATTRIBUTION.md'];
  for (const f of names) {
    const path='data/addressforall/'+f;
    assert.equal(family(path),'addressforall');
    assert.doesNotThrow(()=>checkName(path,'garua-addressforall.zip'));
    assert.throws(()=>checkName(path,'garua-geo.zip'),/Wrong asset family/);
  }
  assert.equal(family('data/ui/building_centers.json'),'geo');
  for (const path of ['data/extra.geojson','data/addressforall/note.json','data/notes.md'])
    assert.throws(()=>family(path),/Unsafe or unsupported asset/);
});

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'garua packs-'));
after(() => fs.rmSync(work, { recursive: true, force: true }));
const tmp = () => fs.mkdtempSync(path.join(work, 'case-'));
const write = (dir, name, data) => {
  const file = path.join(dir, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, data);
  return file;
};
const noNetwork = write(work, 'offline.mjs', 'globalThis.fetch = () => { throw Error("Unexpected network access"); };');
function run(script, args, fail, preload = noNetwork) {
  const cmd = ['--import', pathToFileURL(preload).href, path.resolve(import.meta.dirname, script), ...args];
  const { status, stdout, stderr, error } = spawnSync(process.execPath, cmd, { encoding: 'utf8' });
  assert.ifError(error);
  assert.equal(status, fail ? 1 : 0, stdout + stderr);
  if (fail) assert.match(stderr, fail);
  return stdout;
}

const input = tmp(), release = tmp();
const assets = [
  'anim/run.gbin', 'audio/amb/rain.ogg', 'audio/amb/wind.ogg', 'chars/cat.gmdl',
  'data/city/city-0.gbin', 'data/map.json', 'fonts/Test.woff2', 'fonts/Test-OFL.txt',
  'mobile/nav/chart.json', 'mobile/world/grid.gbin', 'mobile/trips/charts.json',
  'mobile/audio/test.mp3', 'models/car.gmdl', 'tex/world/test.gtex.1.mip',
];
for (const name of assets) write(input, name, Buffer.from(name + '\0\r\n'));
for (const name of ['index.html', 'assets/app.js', 'assets/app.css', '_headers']) {
  write(input, name, 'excluded');
}
const pack = (out, fail) => run('packs.mjs', ['--dist', input, '--tag', 'v1.0.0', '--out', out], fail);
pack(release);
const lock = JSON.parse(fs.readFileSync(path.join(release, 'assets.lock.json')));
const audio = lock.packs.find(p => p.name === 'garua-audio.zip');
const zip = fs.readFileSync(path.join(release, audio.name));
const checkout = () => {
  const root = tmp();
  write(root, 'assets.lock.json', JSON.stringify(lock));
  return root;
};
const install = (root, args, fail) => run('assets.mjs', ['--root', root, ...args], fail);
const local = ['--from', release];
function snapshot(root) {
  return fs.readdirSync(root, { recursive: true }).sort().map(name => {
    const file = path.join(root, name), s = fs.lstatSync(file);
    return [name, s.ino, s.mtimeMs, s.isFile() && sha256(fs.readFileSync(file))];
  });
}

test('reproducible ZIPs include only the public asset folders', () => {
  const second = tmp();
  fs.utimesSync(path.join(input, assets[0]), 100, 100);
  pack(second);
  for (const name of fs.readdirSync(release)) {
    assert.deepEqual(fs.readFileSync(path.join(second, name)), fs.readFileSync(path.join(release, name)));
  }
  assert.equal(lock.files, assets.length);
  assert.equal(lock.packs.find(p => p.name === 'garua-geo.zip').files, 5);
  pack(second, /empty output/);
  const extra = write(input, 'data/app.js', 'excluded');
  pack(tmp(), /unsupported asset/);
  fs.unlinkSync(extra);
  const privateCity = write(input, 'data/city/city.gbin', 'wrong city');
  pack(tmp(), /split Pages/);
  fs.unlinkSync(privateCity);
});

test('layout includes ZIP overhead and splits before 600 MiB', () => {
  const entries = Array.from({ length: 24 }, (_, i) => ({ name: `tex/props_ph/${i}.mip`, size: maxFile }));
  assert.deepEqual(splitPack(entries).map(part => part.length), [23, 1]);
  entries[0].size -= 1024 * 1024;
  assert.equal(splitPack(entries).length, 1);
  assert.equal(splitPack(entries, { files: 80, bytes: 1024 * 1024 }).length, 2);
});

test('include the complete notice tree in each pack and verify it independently of public/', () => {
  const dist = tmp(), out = tmp(), other = tmp(), root = tmp();
  fs.cpSync(input, dist, { recursive: true });
  const names = ['DATA.md', 'performances/Créditos de música.md', 'components/code/NOTICE', 'performances/data.csv'];
  for (const name of names) write(dist, 'licenses/' + name.normalize('NFD'), name + '\r\n');
  const args = ['--dist', dist, '--tag', 'v1.0.0'];
  run('packs.mjs', [...args, '--out', out]);
  fs.renameSync(path.join(dist, 'licenses'), path.join(dist, 'notices'));
  write(dist, 'licenses/unused.txt', 'overridden');
  run('packs.mjs', [...args, '--out', other, '--licenses', path.join(dist, 'notices')]);
  for (const name of fs.readdirSync(out)) {
    assert.deepEqual(fs.readFileSync(path.join(other, name)), fs.readFileSync(path.join(out, name)));
  }
  const manifest = fs.readFileSync(path.join(out, 'assets.lock.json'));
  const data = JSON.parse(manifest);
  assert.equal(data.assets.files, assets.length);
  assert.equal(data.notices.files, names.length);
  assert.equal(data.files, assets.length + names.length * data.packs.length);
  write(root, 'assets.lock.json', manifest);
  install(root, ['--verify', '--from', out]);
  install(root, ['--from', out]);
  const cache = path.join(root, '.garua-assets');
  assert(!fs.existsSync(path.join(root, 'public/licenses')));
  for (const p of data.packs) {
    const base = path.join(cache, 'notices', p.name.slice(0, -4));
    for (const name of names) assert.equal(fs.readFileSync(path.join(base, name), 'utf8'), name + '\r\n');
  }
  const changed = write(cache, 'notices/garua-audio/DATA.md', 'changed');
  install(root, ['--verify'], /DATA\.md/);
  install(root, ['--from', out], /DATA\.md/);
  assert.equal(fs.readFileSync(changed, 'utf8'), 'changed');
  fs.unlinkSync(changed);
  install(root, ['--verify'], /Missing.*DATA\.md/);
  install(root, ['--from', out]);
  for (const p of data.packs) fs.unlinkSync(path.join(cache, p.indexSha256 + '.json'));
  install(root, ['--verify']);
});

test('reject links in notice sources and destinations and forbid cross-pack paths', () => {
  const docs = tmp(), outside = tmp(), out = tmp(), root = tmp();
  write(docs, 'performances/test.md', 'test');
  const args = ['--dist', input, '--tag', 'v1.0.0', '--out', out, '--licenses', docs];
  const link = path.join(docs, 'performances/link');
  fs.symlinkSync(outside, link, 'junction');
  run('packs.mjs', args, /Unsafe notice or link/);
  fs.unlinkSync(link);
  run('packs.mjs', args);
  fs.copyFileSync(path.join(out, 'assets.lock.json'), path.join(root, 'assets.lock.json'));
  fs.mkdirSync(path.join(root, '.garua-assets'));
  fs.symlinkSync(outside, path.join(root, '.garua-assets/notices'), 'junction');
  install(root, ['--from', out], /without links/);
  assert.deepEqual(fs.readdirSync(outside), []);
  assert(!fs.existsSync(path.join(root, 'public')));
  for (const bad of ['licenses/garua-geo/../escape.md', 'licenses/garua-audio/wrong.md',
    'licenses/garua-geo/aux.txt', 'licenses/garua-geo/dir\\evil.txt']) {
    assert.throws(() => checkName(bad, 'garua-geo.zip'));
  }
});

test('a standalone checkout resumes a partial ZIP, reuses complete downloads and drops them after install', () => {
  const root = checkout();
  const scripts = path.join(root, 'tools/open');
  fs.cpSync(import.meta.dirname, scripts, { recursive: true });
  for (const p of lock.packs) {
    const buf = fs.readFileSync(path.join(release, p.name));
    write(root, `.garua-assets/${p.sha256}.zip.part`, p === audio ? buf.subarray(0, 12) : buf);
  }
  const mock = write(root, 'mock.mjs', `
    import assert from 'node:assert/strict';
    import fs from 'node:fs';
    fs.linkSync = () => { throw Object.assign(Error('No hard links'), { code: 'ENOTSUP' }); };
    globalThis.fetch = async (url, { headers }) => {
      assert.equal(url, ${JSON.stringify(audio.url)});
      assert.equal(headers.Range, 'bytes=12-');
      const bytes = fs.readFileSync(${JSON.stringify(path.join(release, audio.name))});
      return new Response(bytes.subarray(12), { status: 206,
        headers: { 'Content-Range': 'bytes 12-${zip.length - 1}/${zip.length}' } });
    };
  `);
  run(path.join(scripts, 'assets.mjs'), [], undefined, mock);
  assert(fs.readdirSync(path.join(root, '.garua-assets')).every(f => f.endsWith('.json')));
  run(path.join(scripts, 'assets.mjs'), ['--verify']);
});

test('offline verification makes no changes, even when assets or the cache are missing', () => {
  const root = checkout();
  let before = snapshot(root);
  install(root, ['--verify'], /Missing/);
  install(root, ['--verify', ...local]);
  assert.deepEqual(snapshot(root), before);
  install(root, local);
  const pub = path.join(root, 'public');
  assert.deepEqual(snapshot(pub).filter(row => row[3]).map(row => row[0].split(path.sep).join('/')), [...assets].sort());
  for (const name of assets) {
    assert.deepEqual(fs.readFileSync(path.join(pub, name)), fs.readFileSync(path.join(input, name)));
  }
  before = snapshot(root);
  install(root, ['--verify']);
  install(root, []);
  assert.deepEqual(snapshot(root), before);
  fs.rmSync(pub, { recursive: true });
  install(root, ['--verify'], /Missing 2 file/);
  install(root, local);
  fs.rmSync(path.join(root, '.garua-assets'), { recursive: true });
  before = snapshot(root);
  install(root, ['--verify']);
  assert.deepEqual(snapshot(root), before);
});

test('repair only missing files and leave local edits and unrelated files alone', () => {
  const root = checkout();
  install(root, local);
  const file = path.join(root, 'public/audio/amb/rain.ogg');
  const other = path.join(root, 'public/audio/amb/wind.ogg');
  write(root, 'public/audio/my-own.ogg', 'bonus');
  fs.unlinkSync(file);
  const original = fs.readFileSync(other);
  fs.writeFileSync(other, Buffer.alloc(original.length));
  const before = snapshot(root);
  install(root, local, /wind\.ogg/);
  install(root, ['--verify'], /wind\.ogg/);
  assert.deepEqual(snapshot(root), before);
  fs.writeFileSync(other, original);
  const onlyAudio = tmp();
  write(onlyAudio, audio.name, zip);
  install(root, ['--from', onlyAudio]);
  assert.equal(fs.readFileSync(path.join(root, 'public/audio/my-own.ogg'), 'utf8'), 'bonus');
  install(root, ['--verify']);
});

test('reject links at checkout, cache, source, archive and destination boundaries', () => {
  const outside = tmp(), root = checkout();
  const link = (base, rel) => {
    const file = path.join(base, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.symlinkSync(outside, file, 'junction');
    return file;
  };
  for (const rel of ['public', '.garua-assets', 'public/audio/amb', 'public/audio/amb/wind.ogg']) {
    const target = link(root, rel);
    install(root, local, /link/);
    fs.unlinkSync(target);
  }
  const inputLink = link(input, 'audio/bad');
  pack(tmp(), /link/);
  fs.unlinkSync(inputLink);
  const alias = path.join(tmp(), 'input');
  fs.symlinkSync(input, alias, 'junction');
  pack(path.join(alias, 'accidental-output'), /outside the input/);
  assert(!fs.existsSync(path.join(input, 'accidental-output')));
  const localDir = tmp();
  link(localDir, audio.name);
  install(checkout(), ['--from', localDir], /regular file/);
  assert.deepEqual(fs.readdirSync(outside), []);
});

test('reject path traversal, Windows device aliases, duplicate and case-folded paths', () => {
  for (const bad of ['audio/../secret.ogg', '/audio/trick.ogg', 'C:/audio/trick.ogg',
    'audio/dir\\bad.ogg', 'audio/COM1.ogg', 'audio/name:stream.ogg', 'audio/.bad.ogg',
    'audio/folder./bad.ogg', 'assets/extra.js', 'tex/../audio/thing.mip']) {
    assert.throws(() => family(bad));
  }
  const seen = new Map();
  register(seen, 'audio/A/b.ogg');
  for (const bad of ['audio/A/b.ogg', 'audio/a/c.ogg', 'audio/A/B.ogg', 'audio/A/b.ogg/sub.ogg']) {
    assert.throws(() => register(seen, bad));
  }
});

test('reject tampered locks, external URLs, wrong totals and oversized archives', () => {
  for (const changes of [{ name: '../outside.zip' }, { url: 'https://example.org/other.zip' },
    { files: 0 }, { bytes: maxZip }, { sha256: 'xyz' }, { unpackedBytes: -1 }]) {
    const copy = structuredClone(lock);
    Object.assign(copy.packs[0], changes);
    assert.throws(() => validate(copy));
  }
  assert.throws(() => validate({ ...lock, files: lock.files + 1 }));
  assert.throws(() => validate({ ...lock, tag: '../release' }));
});

test('reject damaged or noncanonical ZIPs before installing any file', () => {
  const dir = tmp(), root = checkout();
  const file = write(dir, audio.name, zip.subarray(0, -1));
  install(root, ['--from', dir], /Expected .* bytes/);
  assert(!fs.existsSync(path.join(root, 'public')));
  const central = zip.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
  for (const [change, expected] of [
    [b => b.write('audio/../evil1.ogg', 30), /Unsafe/],
    [b => b.writeUInt16LE(8, 8), /compression/],
    [b => b.writeUInt32LE(0xffffffff, 22), /size/],
    [b => b.writeUInt16LE(1, 6), /header/],
    [b => { b[14] ^= 1; }, /CRC/],
    [b => b.writeUInt16LE(0xa1ff, central + 40), /directory/],
    [b => { b[b.length - 1] ^= 1; }, /directory/],
  ]) {
    const bad = Buffer.from(zip);
    change(bad);
    fs.writeFileSync(file, bad);
    const fd = fs.openSync(file, 'r');
    try { assert.throws(() => inspectZip(fd, { ...audio, sha256: sha256(bad) }), expected); }
    finally { fs.closeSync(fd); }
  }
  fs.writeFileSync(file, zip);
  const fd = fs.openSync(file, 'r');
  try { assert.throws(() => inspectZip(fd, { ...audio, sha256: '0'.repeat(64) }), /archive SHA-256/); }
  finally { fs.closeSync(fd); }
});

const ranged = start => new Response(zip.subarray(start), { status: 206,
  headers: { 'Content-Range': `bytes ${start}-${zip.length - 1}/${zip.length}` } });
test('retry a truncated transfer with Range and reuse a complete, verified download', async () => {
  const part = path.join(tmp(), 'download.part');
  let calls = 0;
  const request = async (url, { headers }) => {
    assert.equal(url, audio.url);
    if (!calls++) return new Response(zip.subarray(0, 12));
    assert.equal(headers.Range, 'bytes=12-');
    return ranged(12);
  };
  fs.closeSync((await download(part, audio, request)).fd);
  fs.closeSync((await download(part, audio, request)).fd);
  assert.equal(calls, 2);
  assert.deepEqual(fs.readFileSync(part), zip);
});

test('recover when a server ignores Range and when a cached prefix is corrupt', async () => {
  const part = write(tmp(), 'download.part', Buffer.alloc(9));
  fs.closeSync((await download(part, audio, async () => new Response(zip))).fd);
  assert.deepEqual(fs.readFileSync(part), zip);
  fs.writeFileSync(part, Buffer.alloc(9));
  fs.closeSync((await download(part, audio, async (_, { headers }) =>
    headers.Range ? ranged(9) : new Response(zip))).fd);
  assert.deepEqual(fs.readFileSync(part), zip);
});

test('refuse oversized responses, bad ranges, hard-linked caches and missing releases', async () => {
  const part = write(tmp(), 'download.part', zip.subarray(0, 3));
  await assert.rejects(download(part, audio, async () => ranged(4)), /different byte range/);
  assert.equal(fs.statSync(part).size, 3);
  await assert.rejects(download(part, audio, async () => new Response(Buffer.alloc(zip.length + 1))), /exceeds/);
  assert.equal(fs.statSync(part).size, 0);
  await assert.rejects(download(part, audio, async () => new Response(null, { status: 404 })), /HTTP 404/);
  const other = path.join(tmp(), 'other');
  fs.linkSync(part, other);
  await assert.rejects(download(part, audio, async () => new Response(zip)), /linked download/);
  assert.equal(fs.statSync(other).size, 0);
});

test('the parcel guard covers both ordinary tiles and empty sites', async () => {
  const { checkRecords } = await import('./records.mjs');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sites-'));
  try {
    fs.mkdirSync(path.join(root, 'data/bldg'), { recursive: true });
    for (const name of ['data/bldg/empty.json', 'data/bldg/-1_0.json']) {
      const file = path.join(root, name);
      fs.writeFileSync(file, JSON.stringify([{ id: 'demo', plot: 'example' }]));
      assert.throws(() => checkRecords(root, name), /source identifiers/);
      fs.writeFileSync(file, JSON.stringify([{ id: 'demo' }]));
      checkRecords(root, name);
    }
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('landmark parcels and internal facade notes are rejected', async () => {
  const { checkRecords } = await import('./records.mjs');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'landmarks-'));
  try {
    fs.mkdirSync(path.join(root, 'data/bldg'), { recursive: true });
    const landmark = 'data/landmarks.json', tile = 'data/bldg/1_2.json';
    fs.writeFileSync(path.join(root, landmark), JSON.stringify({ landmarks: [{ id: 'park', plots: ['example'] }] }));
    fs.writeFileSync(path.join(root, tile), JSON.stringify([{ id: 'demo', fac: { zones: [{ note: 'example' }] } }]));
    for (const name of [landmark, tile]) assert.throws(() => checkRecords(root, name), /source identifiers/);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
