import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { address, compare, fingerprint, inspect, main, plain } from './publish.mjs';

const folder = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'publish-test-'));
  for (const [name, text] of Object.entries({ 'index.html': '<p>game</p>', '404.html': 'no', _headers: '/*', 'licenses/index.html': 'terms', 'data/a b.gbin': 'city', 'data/pages/x.html': 'x' })) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true }); fs.writeFileSync(path.join(dir, name), text);
  }
  return dir;
};
/** Answers like Pages: no .html in addresses, its own counter in pages, no _headers. */
const serve = async root => {
  const server = http.createServer((req, res) => {
    let name = decodeURIComponent(req.url.slice(1)); name = name === '' || name.endsWith('/') ? name + 'index.html' : name;
    const file = [name, name + '.html'].map(n => path.join(root.dir, n)).find(f => fs.existsSync(f) && !f.endsWith('_headers'));
    res.setHeader('cross-origin-embedder-policy', 'require-corp'); res.statusCode = file ? 200 : 404;
    let data = file ? fs.readFileSync(file) : Buffer.from('no');
    if (file?.endsWith('.html')) data = Buffer.concat([data, Buffer.from('<!-- Cloudflare Pages Analytics --><script></script><!-- Cloudflare Pages Analytics -->')]);
    res.end(data);
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  return { url: 'http://127.0.0.1:' + server.address().port, close: () => { server.close(); server.closeAllConnections(); } };
};
const quick = { wait: 1, tries: 2, log() {} };

test('addresses and pages as Cloudflare serves them', () => {
  assert.equal(address('index.html'), ''); assert.equal(address('licenses/index.html'), 'licenses/');
  assert.equal(address('404.html'), '404'); assert.equal(address('data/a b.gbin'), 'data/a%20b.gbin');
  assert.equal(plain(Buffer.from('a<!-- Cloudflare Pages Analytics -->z<!-- Cloudflare Pages Analytics -->b')).toString(), 'ab');
});
test('limits and files that do not belong on the site', () => {
  const stops = (name, text, message) => { const dir = folder(); fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true }); if (typeof text === 'number') { fs.writeFileSync(path.join(dir, name), ''); fs.truncateSync(path.join(dir, name), text); } else fs.writeFileSync(path.join(dir, name), text); assert.throws(() => inspect(dir), message); };
  stops('big.bin', 25 * 1024 * 1024 + 1, /25 MiB/); stops('_worker.js', 'x', /Unexpected/); stops('functions/a.js', 'x', /Unexpected/); stops('.env', 'x', /Unexpected/);
  const many = folder(); for (let i = 0; i < 19995; i++) fs.writeFileSync(path.join(many, 'n' + i), '');
  assert.throws(() => inspect(many), /20001 files/); fs.rmSync(path.join(many, 'n0')); assert.equal(inspect(many).size, 20000); fs.rmSync(many, { recursive: true });
  const link = folder(); fs.symlinkSync('/etc/hosts', path.join(link, 'l')); assert.throws(() => inspect(link), /is a link/);
});
test('one wrong bit or one missing file on the site is found', async () => {
  const dir = folder(), files = inspect(dir), root = { dir: folder() }, site = await serve(root);
  try {
    await compare(files, site.url, quick);
    fs.writeFileSync(path.join(root.dir, 'data/a b.gbin'), 'city'.replace('c', 'b')); await assert.rejects(compare(files, site.url, quick), /1 files are wrong.*different content/);
    fs.rmSync(path.join(root.dir, 'data/a b.gbin')); await assert.rejects(compare(files, site.url, quick), /status 404/);
  } finally { site.close(); }
});
test('preview first, then exactly the same build', async () => {
  const dir = folder(), preview = { dir: folder() }, live = { dir: folder() }, a = await serve(preview), b = await serve(live), sent = [];
  fs.writeFileSync(path.join(live.dir, 'index.html'), 'old');
  const how = { at: url => url.includes('preview.') ? a.url : b.url, send(dist, project, branch) { sent.push(branch); fs.cpSync(dist, (branch === 'main' ? live : preview).dir, { recursive: true }); } };
  const run = (...args) => main([...args, '--project', 'my-lima', '--dist', dir], how);
  try {
    const mark = await run('preview'); assert.equal(mark, fingerprint(inspect(dir)));
    await assert.rejects(run('live'), /not the build/); await assert.rejects(run('live', '--fingerprint', 'x'), /not the build/);
    assert.equal(await run('live', '--fingerprint', mark), mark); assert.deepEqual(sent, ['preview', 'main']);
    assert.equal(fs.readFileSync(path.join(live.dir, 'index.html'), 'utf8'), '<p>game</p>');
    await assert.rejects(main(['check', '--project', 'garua-lima', '--dist', dir]), /your own project/); await assert.rejects(main(['check', '--project', 'a;b', '--dist', dir]), /Name the/);
  } finally { a.close(); b.close(); }
});
