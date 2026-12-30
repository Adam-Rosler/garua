// Checks a build folder, then compares the published site with it.
//   node tools/open/live.mjs --local dist
//   node tools/open/live.mjs https://garua-lima.pages.dev dist
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const [where, folder] = process.argv.slice(2);
if (!where || !folder) throw Error('Usage: live.mjs <--local|https://site> <dist>');
const MB = 1024 * 1024;
const sha = data => createHash('sha256').update(data).digest('hex');
const files = fs.readdirSync(folder, { recursive: true }).map(name => name.split(path.sep).join('/'))
  .filter(name => fs.lstatSync(path.join(folder, name)).isFile()).sort();
const read = name => fs.readFileSync(path.join(folder, name));

// Cloudflare Pages limits, and nothing on the site may run on a server.
for (const name of ['index.html', '404.html', '_headers', 'data/city/city-0.gbin', 'licenses/index.html'])
  if (!files.includes(name)) throw Error('Missing ' + name);
if (files.length > 20000) throw Error(files.length + ' files. Pages allows 20,000');
for (const name of files) {
  if (fs.statSync(path.join(folder, name)).size > 25 * MB) throw Error(name + ' is larger than 25 MiB');
  if (name === '_worker.js' || name.startsWith('functions/') || /(^|\/)\.|\.(map|ts|env)$/.test(name)) throw Error('Unexpected file ' + name);
}
const html = read('index.html').toString();
const code = files.filter(name => name.startsWith('assets/'));
if (!code.some(name => html.includes(name))) throw Error('index.html does not load this build');
console.log(files.length + ' files are ready');
if (where === '--local') process.exit();

const get = async name => {
  const res = await fetch(new URL(name, where + '/'), { headers: { 'Cache-Control': 'no-cache' }, redirect: 'follow' });
  if (!res.ok) throw Error(name + ' returned ' + res.status);
  return { res, data: Buffer.from(await res.arrayBuffer()) };
};
const entry = code.filter(name => html.includes(name));
// The new version takes a moment to reach every location.
for (let i = 0; ; i++) {
  const page = await get('').catch(error => ({ error }));
  const text = page.data?.toString() ?? '';
  if (entry.every(name => text.includes(name))) {
    if (page.res.headers.get('cross-origin-embedder-policy') !== 'require-corp') throw Error('The isolation headers are missing');
    break;
  }
  if (i === 30) throw Error('The site still serves another version', { cause: page.error });
  await new Promise(done => setTimeout(done, 10000));
}
const data = files.filter(name => /^(data|models|tex|audio|anim|chars|mobile)\//.test(name));
const step = Math.max(1, Math.floor(data.length / 150));
const list = [...code, ...data.filter((_, i) => i % step === 0)];
let at = 0;
await Promise.all(Array.from({ length: 8 }, async () => {
  while (at < list.length) {
    const name = list[at++];
    if (sha((await get(name)).data) !== sha(read(name))) throw Error(name + ' differs on the site');
  }
}));
const missing = await fetch(new URL('data/not-a-file.gbin', where + '/'));
if (missing.status !== 404) throw Error('A missing file returned ' + missing.status);
console.log('The live site matches this build: ' + code.length + ' code files and ' + (list.length - code.length) + ' game files checked');
